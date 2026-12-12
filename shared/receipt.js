// A portable receipt contains public delivery fields. Private source material stays in the workspace.
export function publicationReceipt(data) {
  const proof = [...(data.operations?.proofs || [])]
    .reverse()
    .find(
      (p) =>
        !p.session &&
        data.published &&
        p.proposalId === data.published.proposalId &&
        p.edition === data.published.edition,
    );
  if (!proof) return null;
  const output = (result) => ({
    status: result.status,
    readAt: result.at,
    url: result.url,
    fields: (result.fields || []).map(({ field, expected, observed, match }) => ({
      field,
      expected,
      observed,
      match,
    })),
  });
  return {
    format: 'eventproof.publication-receipt.v1',
    workspace: data.id,
    edition: proof.edition,
    checkedAt: proof.at,
    guide: output(proof.guide),
    calendar: output(proof.calendar),
  };
}
