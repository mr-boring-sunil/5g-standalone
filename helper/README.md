# Restricted Unix socket helper

The helper is a separate service with one operation, `helper.status`. It reports availability and protocol version. The request is one UTF-8 JSON line followed by a write-side shutdown.

```json
{"operation":"helper.status","args":{}}
```

The service accepts one request per connection, with a 4096-byte limit, a two-second deadline, and at most 32 concurrent connections. Postponing dispatch until the connection's write side closes allows the server to reject trailing requests. Replies are one JSON line containing either `data` or an `error.code`.

## Deployment

Use the included systemd units on a Linux host using systemd. Create a dedicated `ran-helper` service account and a `ran-api` group. Give only the dedicated API and worker account membership in that group. Install the project under `/opt/ran-platform` with code and parent directories owned by root and writable only by root. Adjust the fixed Node.js executable path in the service unit if needed and install both units in the system unit directory.

After enabling and starting `ran-helper.socket`, verify that `/run/ran-helper` is root-owned and mode `0755`, and that `helper.sock` is root-owned with group `ran-api` and mode `0660`. Verify that a member of `ran-api` can submit a status request and that a local user outside the group receives a permission error. The service accepts only the socket inherited from systemd. Leave its capability set empty for the current allowlist.

See the [threat review](THREAT-REVIEW.md) before extending the protocol.

## Opt-in lab mutations

Use a dedicated Linux VM. Install `systemd/ran-helper.service.d/lab.conf` as a drop-in only on that VM. It gives the root helper a bounded capability set of `CAP_SYS_ADMIN`, `CAP_NET_ADMIN`, and `CAP_NET_RAW` and makes its network and namespace mount directory private. The helper refuses startup if it cannot verify isolation when mutation mode is requested. Keep the helper code, its systemd unit and drop-in, and the socket directory root-owned. Leave the default status-only configuration in place on other hosts.

Lab namespace handles and managed resource identities last for the lifetime of the service. Restarting the service discards the lab state. A failed verification blocks the affected lab from further changes. Inspect the history before restarting the dedicated service to reset its labs. The host network remains read-only in the application.
