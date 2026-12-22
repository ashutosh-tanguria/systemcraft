# Technical references checked for planning
Use official docs and verify installed versions before implementation. These support architecture choices, not proof the proposed game is unique.
- OpenAI AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md
- Codex iterative workflows: https://github.com/openai/openai-cookbook/blob/main/examples/codex/iterating-development-workflows-with-codex.md
- React Three Fiber: https://r3f.docs.pmnd.rs/ ; performance https://r3f.docs.pmnd.rs/advanced/scaling-performance
- Three.js physics: https://threejs.org/manual/pages/physics.html
- Rapier wrapper compatibility: https://pmndrs.github.io/react-three-rapier/
- Colyseus authoritative rooms: https://docs.colyseus.io/ ; server https://docs.colyseus.io/server
- Pyodide worker execution: https://pyodide.org/en/314.0.0/usage/webworker.html ; worker responsiveness is not a complete security boundary.
- WebAssembly security model: https://webassembly.org/docs/security/
Additional docs to verify during implementation: MDN WebRTC/getUserMedia, Yjs, Monaco, Playwright, IndexedDB, service workers and chosen isolation runtime. No paid provider is a required dependency.
