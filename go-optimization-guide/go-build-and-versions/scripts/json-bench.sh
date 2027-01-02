#!/usr/bin/env bash
# json-bench.sh — benchmark encoding/json v1 (and v2 when available) on this Go toolchain.
#
# Usage: json-bench.sh [extra go test flags, e.g. -benchtime=1x]
#
# Context: the guide's Go 1.27 tracking found encoding/json v1 decode 25-42% faster
# but encode 48-51% slower (v1 now sits on the json/v2 compatibility layer), and
# recommends measuring JSON encode hot paths before/after upgrading and considering
# encoding/json/v2 directly. This script measures both on your machine: small and
# medium payloads, Marshal and Unmarshal, allocs/op included.
set -euo pipefail

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

case "${1:-}" in -h|--help) usage 0 ;; esac

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp"
go mod init jsonbench >/dev/null 2>&1

cat > bench_test.go <<'EOF'
package jsonbench

import (
	"encoding/json"
	"testing"
)

type Small struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Active bool   `json:"active"`
}

type Item struct {
	SKU   string  `json:"sku"`
	Qty   int     `json:"qty"`
	Price float64 `json:"price"`
}

type Medium struct {
	ID    int               `json:"id"`
	Name  string            `json:"name"`
	Email string            `json:"email"`
	Tags  []string          `json:"tags"`
	Meta  map[string]string `json:"meta"`
	Items []Item            `json:"items"`
}

var small = Small{ID: 42, Name: "widget", Active: true}
var medium = Medium{
	ID: 42, Name: "widget", Email: "user@example.com",
	Tags: []string{"a", "b", "c", "d"},
	Meta: map[string]string{"region": "eu-west-1", "tier": "pro", "lang": "en"},
	Items: []Item{
		{SKU: "SKU-001", Qty: 2, Price: 9.99},
		{SKU: "SKU-002", Qty: 1, Price: 19.50},
		{SKU: "SKU-003", Qty: 5, Price: 0.99},
	},
}

var smallPayload, _ = json.Marshal(small)
var mediumPayload, _ = json.Marshal(medium)

var (
	outBytes []byte
	outSmall Small
	outMed   Medium
)

func BenchmarkMarshalSmall(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		outBytes, _ = json.Marshal(small)
	}
}

func BenchmarkUnmarshalSmall(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		_ = json.Unmarshal(smallPayload, &outSmall)
	}
}

func BenchmarkMarshalMedium(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		outBytes, _ = json.Marshal(medium)
	}
}

func BenchmarkUnmarshalMedium(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		_ = json.Unmarshal(mediumPayload, &outMed)
	}
}
EOF

if go list encoding/json/v2 >/dev/null 2>&1; then
  cat > bench_v2_test.go <<'EOF'
package jsonbench

import (
	jsonv2 "encoding/json/v2"
	"testing"
)

func BenchmarkMarshalSmallV2(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		outBytes, _ = jsonv2.Marshal(small)
	}
}

func BenchmarkUnmarshalSmallV2(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		_ = jsonv2.Unmarshal(smallPayload, &outSmall)
	}
}

func BenchmarkMarshalMediumV2(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		outBytes, _ = jsonv2.Marshal(medium)
	}
}

func BenchmarkUnmarshalMediumV2(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		_ = jsonv2.Unmarshal(mediumPayload, &outMed)
	}
}
EOF
else
  echo "(encoding/json/v2 not available on this toolchain; benchmarking v1 only)" >&2
fi

echo "go version: $(go version)" >&2
go test -run '^$' -bench . -benchmem -count=1 "$@"
