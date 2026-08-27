// frontend/src/lib/queryKeys.ts
// Centralized react-query key factory. Nothing consumes these yet this phase
// (QueryClientProvider is wired so Phase 8+ can start using it) -- this file
// exists so later phases have one place to add keys instead of scattering
// string literals across hooks.

export const queryKeys = {
  sessions: {
    all: ['sessions'] as const,
    detail: (sessionId: string) => ['sessions', sessionId] as const,
  },
  clusters: {
    bySession: (sessionId: string) => ['clusters', sessionId] as const,
  },
  personas: {
    all: ['personas'] as const,
    detail: (personaId: string) => ['personas', personaId] as const,
    interactions: (personaId: string) => ['personas', personaId, 'interactions'] as const,
    beliefs: (personaId: string) => ['personas', personaId, 'beliefs'] as const,
    competence: (personaId: string) => ['personas', personaId, 'competence'] as const,
  },
  circuits: {
    all: ['circuits'] as const,
    detail: (circuitId: string) => ['circuits', circuitId] as const,
  },
  sourceLists: {
    all: ['source-lists'] as const,
    detail: (listId: string) => ['source-lists', listId] as const,
  },
  ingest: {
    all: ['ingest'] as const,
    detail: (ingestId: string) => ['ingest', ingestId] as const,
  },
  research: {
    defaultSources: ['research', 'default-sources'] as const,
    sourceSearch: (query: string) => ['research', 'sources', query] as const,
    index: ['research', 'index'] as const,
    chat: (sessionId: string) => ['research', 'chat', sessionId] as const,
  },
  wiki: {
    vault: ['wiki-vault'] as const,
    tags: ['wiki-vault', 'tags'] as const,
  },
  tasks: {
    all: ['tasks'] as const,
    detail: (taskId: string) => ['tasks', taskId] as const,
  },
};
