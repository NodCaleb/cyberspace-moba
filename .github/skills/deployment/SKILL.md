---
name: deployment
description: "Prepare a local release package and validate demo readiness."
---

Read event submission rules. Identify the output folder and build command. Use the existing lockfile and documented runtime. Build, inspect the output for sensitive files and missing assets, then launch it from an isolated directory using the intended serving method. Test once with the expected network constraints. Record artifact path, exact run command, fallback and what remains unverified. Keep remote publication separate.
