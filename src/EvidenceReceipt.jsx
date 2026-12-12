import React from 'react';
import { FileDown } from 'lucide-react';
import { publicationReceipt } from '../shared/receipt.js';

export default function EvidenceReceipt({ data }) {
  const receipt = publicationReceipt(data);
  if (!receipt) return null;
  function download() {
    const file = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'eventproof-edition-' + receipt.edition + '-receipt.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button onClick={download}>
      <FileDown size={15} /> Download verification receipt
    </button>
  );
}
