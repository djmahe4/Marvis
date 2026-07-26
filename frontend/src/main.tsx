import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.tsx'
import { WorkspaceProvider } from './shell/WorkspaceContext'

// QueryClientProvider wraps the app so Phase 8+ surfaces can start using
// react-query hooks; nothing consumes it yet this phase (existing screens
// keep their raw fetch() calls unchanged, per the zero-behavior-change gate).
const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <WorkspaceProvider>
        <App />
      </WorkspaceProvider>
    </QueryClientProvider>
  </StrictMode>,
)
