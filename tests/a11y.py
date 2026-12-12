"""Run axe WCAG 2.0/2.1 A and AA rules against the rendered page."""

from pathlib import Path


def scan_wcag(page, view):
    library = Path("node_modules/axe-core/axe.min.js")
    if not page.evaluate("Boolean(globalThis.axe)"):
        page.evaluate(library.read_text(encoding="utf-8"))
    result = page.evaluate("""async () => {
      const results=await axe.run(document, {runOnly:{type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
      return {passes:results.passes.length,incomplete:results.incomplete.length,violations:results.violations.map(v=>({
        id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,reason:n.failureSummary}))
      }))};
    }""")
    assert not result["violations"], (view, result["violations"])
    print(
        f"PASS axe {view}: {result['passes']} rules passed, {result['incomplete']} need review, zero detected WCAG 2.0/2.1 A/AA violations."
    )
