#!/usr/bin/env bash
# Rewrites the local env file (.env.local, else .env) in the layout of .env.example: its order,
# group comments and blank lines, with the local values. Never prints a value.
# Refuses when the two files do not set the same variables; fix that first.
set -euo pipefail
example=.env.example
local_file=""
for f in .env.local .env; do
  if [ -f "$f" ]; then local_file=$f; break; fi
done
if [ -z "$local_file" ] || [ ! -f "$example" ]; then
  echo "env-align: needs $example and .env.local or .env" >&2
  exit 2
fi

EXAMPLE=$example LOCAL=$local_file perl -e '
  my $re = qr/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/;
  open my $l, "<", $ENV{LOCAL} or die; my %value; my @local;
  while (<$l>) { if (/$re/) { $value{$1} = $_; push @local, $1 } }
  close $l;
  open my $e, "<", $ENV{EXAMPLE} or die; my @out; my %seen;
  while (<$e>) {
    if (/$re/) {
      exists $value{$1} or die "env-align: $ENV{LOCAL} lacks $1\n";
      push @out, $value{$1}; $seen{$1} = 1;
    } else { push @out, $_ }
  }
  close $e;
  for (@local) { $seen{$_} or die "env-align: $ENV{EXAMPLE} lacks $_\n" }
  open my $o, ">", "$ENV{LOCAL}.tmp" or die; print $o @out; close $o;
  rename "$ENV{LOCAL}.tmp", $ENV{LOCAL} or die;
'
echo "$local_file now follows the order of $example"
