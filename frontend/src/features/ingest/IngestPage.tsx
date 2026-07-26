// frontend/src/features/ingest/IngestPage.tsx
// /ingest -- IngestComposer + IngestLibrary combined per the route table.
import React from 'react';
import IngestComposer from './IngestComposer';
import IngestLibrary from './IngestLibrary';

export const IngestPage: React.FC = () => (
  <div className="space-y-8">
    <div>
      <h2 className="text-xl font-bold text-gray-100">Ingest</h2>
      <p className="text-sm text-gray-500">Bring anything in.</p>
    </div>
    <IngestComposer />
    <IngestLibrary />
  </div>
);

export default IngestPage;
