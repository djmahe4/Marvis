//frontend/src/features/analytics/hooks.tsx
//react -query hooks for marvis/api/routers/genai.py (RPD, TPM, RPD limits, TPM limits, list models).
import { apiBase } from '../../lib/api';

const MODELS = [
  'gemma-4-31b-it',
  'gemma-4-27b-a4b-it',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
];

export const fetchAnalytics = async () => {
    try {
      // Fetch dynamic metrics for all monitored models in parallel
      const results = await Promise.all(
        MODELS.map(async (model) => {
          const res = await fetch(`${apiBase()}/api/v1/genai/rpd/${model}`);
          const json = await res.json();
          return {
            name: model,
            rpd: typeof json === 'object' && json.limit ? json.limit : (typeof json === 'number' ? 500 : 1500),
            usage: typeof json === 'object' && json.current !== undefined ? json.current : (typeof json === 'number' ? json : 0),
          };
        })
      );
      return results;
    } catch (err) {
      console.error('Failed to fetch dynamic RPD analytics:', err);
      throw err;
    }
};

export const listModels = async () => {
  try {
    const res = await fetch(`${apiBase()}/api/v1/genai/list_models`);
    const json = await res.json();
    return json.models || [];
  }
    catch (err) {
        console.error('Failed to fetch model list:', err);
        throw err;
    }
};