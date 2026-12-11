# Helper threat review

The API and worker are unprivileged. The helper authenticates their service identity through a root-owned Unix socket. A compromised API can call the entire helper allowlist.

- Keep mutations disabled by default. The opt-in deployment uses private network and mount namespaces on an isolated VM and a private `/run/netns`. The helper requires a private tmpfs mount at `/run/netns` and a starting network with only loopback. It rejects a matching PID 1 network namespace identity whenever that identity is readable.
- Only namespaces created in the current helper lifetime are eligible for changes. Check the namespace handle identity before each operation. Keep both veth ends inside that namespace. Restrict VLAN parents and route devices to managed links.
- Validate each named operation independently. Use a fixed iproute2 executable and argument arrays. A per-helper queue lock rejects concurrent configuration work. Validate dependencies against live state and bind deletion or replacement to a resource identifier.
- Treat a timeout, lost reply, or failed postcondition as unverified. Do not retry automatically. Stop mutations in the affected lab namespace after an uncertain result.
- The helper logs operation names and outcomes. The API records the actor and validated inputs in PostgreSQL. Never expose command stderr, session cookies, or subprocess environment values.
- Creation and deletion of named namespaces require mount and network capabilities. The opt-in service bounds these to `CAP_SYS_ADMIN` and `CAP_NET_ADMIN`. Because `CAP_SYS_ADMIN` is broad, run this service only on a dedicated lab VM.

## Traffic controls and probes

Traffic shaping is limited to opt-in lab namespaces and verified managed links. A managed policy uses its own root netem handle and removal checks the current handle and settings. The helper rejects foreign qdiscs. Diagnostic tests generate traffic only across a temporary, disconnected two-namespace veth link using fixed addresses and ports, with no caller-provided destinations. Probe time, throughput, output, and concurrency are bounded. The opt-in profile enables the socket families and raw ICMP capability needed by the probes. It remains confined to a dedicated lab VM.
