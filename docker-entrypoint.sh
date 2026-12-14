#!/bin/sh
# Make sure the persisted data volume is writable by the unprivileged user,
# then drop privileges and exec the server.
set -e

mkdir -p /app/data
chown -R app:app /app/data

exec su -s /bin/sh -c "exec $*" app
