from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    if len(sys.argv) < 2:
        print("Uso: python .alethe/query_graph.py <termo>")
        sys.exit(1)

    term = sys.argv[1].lower()
    graph_file = ROOT / "graphify-out" / "graph.json"
    if not graph_file.is_file():
        print("Cache graphify-out/graph.json não encontrado. Execute: python -m graphify extract . --code-only")
        sys.exit(0)

    try:
        data = json.loads(graph_file.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"Erro ao ler graph.json: {exc}")
        sys.exit(1)

    nodes = data.get("nodes", []) if isinstance(data, dict) else []
    edges = (data.get("links", []) + data.get("edges", [])) if isinstance(data, dict) else []

    matched_ids: set[str] = set()
    node_matches: list[str] = []
    edge_matches: list[str] = []

    for node in nodes:
        if not isinstance(node, dict):
            continue
        serialized = json.dumps(node, ensure_ascii=False)
        if term in serialized.lower():
            node_id = str(node.get("id", ""))
            if node_id:
                matched_ids.add(node_id)
            if len(node_matches) < 12:
                compact = {
                    k: node[k]
                    for k in ("id", "label", "type", "file", "source_file", "line")
                    if k in node
                }
                node_matches.append(json.dumps(compact or node, ensure_ascii=False)[:220])

    for edge in edges:
        if not isinstance(edge, dict):
            continue
        src = str(edge.get("source", ""))
        tgt = str(edge.get("target", ""))
        serialized = json.dumps(edge, ensure_ascii=False)
        if src in matched_ids or tgt in matched_ids or term in serialized.lower():
            if len(edge_matches) < 18:
                compact = {
                    k: edge[k]
                    for k in ("source", "target", "relation", "type", "label")
                    if k in edge
                }
                edge_matches.append(json.dumps(compact or edge, ensure_ascii=False)[:220])

    if not node_matches and not edge_matches:
        print(f"Nenhuma referência AST encontrada para '{term}'.")
        return

    if node_matches:
        print(f"Nós AST ({len(node_matches)}):")
        for line in node_matches:
            print(f"- {line}")

    if edge_matches:
        print(f"Dependências/Arestas AST ({len(edge_matches)}):")
        for line in edge_matches:
            print(f"- {line}")


if __name__ == "__main__":
    main()
