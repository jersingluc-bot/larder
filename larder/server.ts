import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 6_000_000;

interface NeededItemInput {
  key: string;
  name: string;
  quantity: number | null;
  unit: string;
}

function parseImagePayload(raw: string): { mimeType: string; data: string } | null {
  const trimmed = raw.trim();
  const dataUrlMatch = trimmed.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (dataUrlMatch) {
    return {
      mimeType: dataUrlMatch[1],
      data: dataUrlMatch[2],
    };
  }
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return {
      mimeType: 'image/jpeg',
      data: trimmed,
    };
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '7mb' }));

  app.post('/api/cupboard-scan', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'Server Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const rawImage = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      if (!rawImage || rawImage.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: 'Please provide a valid photo under 4.5 MB.' });
        return;
      }

      const parsedImage = parseImagePayload(rawImage);
      if (!parsedImage || !ALLOWED_MIME_TYPES.has(parsedImage.mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
        return;
      }

      const rawItems = Array.isArray(req.body?.neededItems) ? req.body.neededItems : [];
      const neededItems: NeededItemInput[] = rawItems
        .slice(0, 150)
        .filter(
          (item: unknown): item is NeededItemInput =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as NeededItemInput).key === 'string' &&
            typeof (item as NeededItemInput).name === 'string'
        )
        .map((item: NeededItemInput) => ({
          key: item.key.slice(0, 200),
          name: item.name.slice(0, 120),
          quantity: typeof item.quantity === 'number' ? item.quantity : null,
          unit: typeof item.unit === 'string' ? item.unit.slice(0, 40) : '',
        }));

      const validKeys = new Set(neededItems.map((i) => i.key));

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const listContext =
        neededItems.length > 0
          ? JSON.stringify(
              neededItems.map((i) => ({
                key: i.key,
                name: i.name,
                needed: [i.quantity, i.unit].filter(Boolean).join(' ') || 'some',
              }))
            )
          : '[]';

      const promptText = [
        'Inspect this photo of a kitchen cupboard, pantry shelf, refrigerator, or counter.',
        '1. List the distinct food ingredients, condiments, produce, or pantry items you can clearly identify in the photo (detectedItems).',
        '2. Compare what is clearly visible against this shopping list of needed items:',
        listContext,
        'Return matchedItems ONLY for needed items that are genuinely visible in the photo (including obvious equivalences like olive oil bottle -> Extra virgin olive oil, dry spaghetti box -> Spaghetti, tinned tomatoes -> Crushed tomatoes, garlic bulb -> Garlic).',
        'Do not guess or include items you cannot actually see. Every matched key must come verbatim from the needed list.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: parsedImage.mimeType,
                data: parsedImage.data,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction:
            'You are a careful kitchen inventory vision assistant. Only report food items actually visible in the image and only match shopping list keys with clear visual evidence.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'All food ingredients or pantry items clearly visible in the image.',
              },
              matchedItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: {
                      type: Type.STRING,
                      description: 'Exact key from the neededItems input array.',
                    },
                    detectedAs: {
                      type: Type.STRING,
                      description: 'Short description of what was seen in the cupboard.',
                    },
                    confidence: {
                      type: Type.STRING,
                      description: 'high or medium',
                    },
                  },
                  required: ['key', 'detectedAs', 'confidence'],
                },
              },
            },
            required: ['detectedItems', 'matchedItems'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: {
        detectedItems?: unknown;
        matchedItems?: unknown;
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Could not interpret the scan result. Please try again.' });
        return;
      }

      const detectedItems = Array.isArray(parsed.detectedItems)
        ? parsed.detectedItems
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 40)
        : [];

      const seenKeys = new Set<string>();
      const matchedItems = Array.isArray(parsed.matchedItems)
        ? parsed.matchedItems
            .filter((item): item is { key: string; detectedAs: string; confidence: string } => {
              if (typeof item !== 'object' || item === null) return false;
              const rec = item as Record<string, unknown>;
              if (typeof rec.key !== 'string' || !validKeys.has(rec.key)) return false;
              if (seenKeys.has(rec.key)) return false;
              seenKeys.add(rec.key);
              return typeof rec.detectedAs === 'string';
            })
            .map((item) => ({
              key: item.key,
              detectedAs: item.detectedAs.slice(0, 80),
              confidence: item.confidence === 'high' ? 'high' : 'medium',
            }))
        : [];

      res.json({ detectedItems, matchedItems });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to scan cupboard photo right now.';
      console.error('Cupboard scan error:', message);
      res.status(502).json({
        error: 'Could not scan your cupboard photo right now. Please try again.',
      });
    }
  });

  app.post('/api/recipe-scan', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'Server Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const rawImage = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      if (!rawImage || rawImage.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: 'Please provide a valid recipe photo under 4.5 MB.' });
        return;
      }

      const parsedImage = parseImagePayload(rawImage);
      if (!parsedImage || !ALLOWED_MIME_TYPES.has(parsedImage.mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const promptText = [
        'Extract the recipe shown in this photo (from a cookbook page, magazine, printed sheet, or handwritten note).',
        'Extract:',
        '- title: The recipe name.',
        '- category: Best match from Dinner, Breakfast, Lunch, Baking, or Snack.',
        '- prepMinutes: Estimated total prep and cook time in minutes (integer). Default to 30 if not stated.',
        '- servings: Number of servings or yield (integer). Default to 2 if not stated.',
        '- bookPage: If a page number is clearly printed at the corner/header/footer of the page, extract just the number (otherwise empty string).',
        '- ingredients: Every ingredient listed in the recipe, split into numeric quantity (or null if "to taste"/unquantified, converting fractions like 1/2 to 0.5), normalized unit (e.g. g, kg, ml, l, tsp, tbsp, cups, cloves, pcs, cans, slices, bunches, or empty string), clean ingredient name, and best grocery aisle from: Produce, Dairy & Eggs, Meat & Seafood, Bakery, Pantry, Spices & Oils, Frozen, Other.',
        '- notes: Concise summary of the cooking instructions/method shown on the page (or empty string if none visible).',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: parsedImage.mimeType,
                data: parsedImage.data,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction:
            'You are a precise culinary OCR and recipe structuring assistant. Extract only ingredients and details present in the photo without inventing extra ingredients.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              prepMinutes: { type: Type.INTEGER },
              servings: { type: Type.INTEGER },
              bookPage: { type: Type.STRING },
              notes: { type: Type.STRING },
              ingredients: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    quantity: { type: Type.NUMBER, nullable: true },
                    unit: { type: Type.STRING },
                    name: { type: Type.STRING },
                    aisle: { type: Type.STRING },
                  },
                  required: ['unit', 'name', 'aisle'],
                },
              },
            },
            required: ['title', 'category', 'prepMinutes', 'servings', 'ingredients'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        res.status(502).json({ error: 'Could not read the recipe from that photo. Please try a clearer shot.' });
        return;
      }

      const validCategories = new Set(['Dinner', 'Breakfast', 'Lunch', 'Baking', 'Snack']);
      const validAisles = new Set([
        'Produce',
        'Dairy & Eggs',
        'Meat & Seafood',
        'Bakery',
        'Pantry',
        'Spices & Oils',
        'Frozen',
        'Other',
      ]);

      const title =
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 140)
          : 'Scanned Recipe';
      const category =
        typeof parsed.category === 'string' && validCategories.has(parsed.category)
          ? parsed.category
          : 'Dinner';
      const prepMinutes =
        typeof parsed.prepMinutes === 'number' && Number.isFinite(parsed.prepMinutes)
          ? Math.min(600, Math.max(1, Math.round(parsed.prepMinutes)))
          : 30;
      const servings =
        typeof parsed.servings === 'number' && Number.isFinite(parsed.servings)
          ? Math.min(50, Math.max(1, Math.round(parsed.servings)))
          : 2;
      const bookPage =
        typeof parsed.bookPage === 'string' ? parsed.bookPage.trim().slice(0, 16) : '';
      const notes =
        typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 2000) : '';

      const rawIngredients = Array.isArray(parsed.ingredients) ? parsed.ingredients : [];
      const ingredients = rawIngredients
        .slice(0, 80)
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .map((item) => {
          const name = typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '';
          if (!name) return null;
          const quantity =
            typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0
              ? Math.round(item.quantity * 100) / 100
              : null;
          const unit = typeof item.unit === 'string' ? item.unit.trim().slice(0, 30) : '';
          const aisle =
            typeof item.aisle === 'string' && validAisles.has(item.aisle) ? item.aisle : 'Other';
          return { quantity, unit, name, aisle };
        })
        .filter((x): x is { quantity: number | null; unit: string; name: string; aisle: string } => x !== null);

      res.json({
        title,
        category,
        prepMinutes,
        servings,
        bookPage,
        notes,
        ingredients,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to scan recipe photo right now.';
      console.error('Recipe scan error:', message);
      res.status(502).json({
        error: 'Could not extract ingredients from that photo right now. Please try again.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Larder server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
