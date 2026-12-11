# Restricted helper

This directory reserves the entry point for the restricted helper. When an authorized step needs privileged operations, define its allowed actions and targets here. The API must run as an unprivileged user and must never expose arbitrary command execution. The helper is unavailable in the skeleton.
