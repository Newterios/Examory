#!/bin/sh
# Creates the buckets and the service keys through the admin API (idempotent).
#   uploads      raw student files, only the files service
#   submissions  extracted text; files writes, the integrity worker only reads
# Garage grants rights per bucket, not per prefix, hence two buckets.
set -eu
api=http://garage:3903/v2
call() { # method path [json]
  curl -fsS -X "$1" -H "Authorization: Bearer $GARAGE_ADMIN_TOKEN" -H 'Content-Type: application/json' ${3:+-d "$3"} "$api/$2"
}
bucket_id() { call GET "GetBucketInfo?globalAlias=$1" 2>/dev/null | tr -d ' \n' | sed -n 's/^{"id":"\([0-9a-f]*\)".*/\1/p'; }
key() { # name id secret
  call GET "GetKeyInfo?id=$2" >/dev/null 2>&1 ||
    call POST ImportKey "{\"name\":\"$1\",\"accessKeyId\":\"$2\",\"secretAccessKey\":\"$3\"}" >/dev/null
}
allow() { # bucket key read write
  call POST AllowBucketKey "{\"bucketId\":\"$(bucket_id "$1")\",\"accessKeyId\":\"$2\",\"permissions\":{\"read\":$3,\"write\":$4,\"owner\":false}}" >/dev/null
}
for b in uploads submissions; do
  [ -n "$(bucket_id $b)" ] || call POST CreateBucket "{\"globalAlias\":\"$b\"}" >/dev/null
  [ -n "$(bucket_id $b)" ] || { echo "bucket $b was not created" >&2; exit 1; }
done
key files_writer "$FILES_S3_ACCESS_KEY" "$FILES_S3_SECRET_KEY"
key integrity_reader "$INTEGRITY_S3_ACCESS_KEY" "$INTEGRITY_S3_SECRET_KEY"
allow uploads "$FILES_S3_ACCESS_KEY" true true
allow submissions "$FILES_S3_ACCESS_KEY" true true
allow submissions "$INTEGRITY_S3_ACCESS_KEY" true false
echo "object storage ready"
