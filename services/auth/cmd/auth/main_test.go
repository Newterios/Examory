package main

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/Newterios/Examory/services/platform/logging"
)

func setRequired(t *testing.T) {
	t.Helper()
	for k, v := range map[string]string{
		"AUTH_DATABASE_URL": "postgres://x@localhost/auth", "AUTH_REDIS_ADDR": "localhost:6379",
		"AUTH_KAFKA_BROKERS": "localhost:9092", "AUTH_DEV_MODE": "true",
	} {
		t.Setenv(k, v)
	}
}

func TestLoginLimitSettings(t *testing.T) {
	for name, c := range map[string]struct {
		env              map[string]string
		networks         []string
		failures, campus int
	}{
		"nothing set": {nil, nil, 10, 100},
		// Compose passes an empty string when the variable is not set.
		"empty list": {map[string]string{"AUTH_CAMPUS_CIDRS": ""}, nil, 10, 100},
		"campus": {map[string]string{"AUTH_CAMPUS_CIDRS": "203.0.113.0/24, 2001:db8::/48", "AUTH_CAMPUS_LOGIN_FAILURES": "300", "AUTH_LOGIN_FAILURES_PER_IP": "7"},
			[]string{"203.0.113.0/24", "2001:db8::/48"}, 7, 300},
	} {
		t.Run(name, func(t *testing.T) {
			setRequired(t)
			for k, v := range c.env {
				t.Setenv(k, v)
			}
			s, err := load()
			if err != nil {
				t.Fatal(err)
			}
			var got []string
			for _, n := range s.campusNetworks {
				got = append(got, n.String())
			}
			if !slices.Equal(got, c.networks) || s.loginFailures != c.failures || s.campusLoginFailures != c.campus {
				t.Fatalf("networks %v, failures %d, campus %d", got, s.loginFailures, s.campusLoginFailures)
			}

			var out bytes.Buffer
			logLoginLimits(logging.New(&out, "auth", "info"), s)
			var line struct {
				Failures int      `json:"failures_per_minute"`
				Campus   int      `json:"campus_failures_per_minute"`
				Networks []string `json:"campus_networks"`
			}
			if err := json.Unmarshal(out.Bytes(), &line); err != nil {
				t.Fatalf("log %q: %v", out.String(), err)
			}
			if line.Failures != c.failures || line.Campus != c.campus || !slices.Equal(line.Networks, c.networks) {
				t.Fatalf("log %s", out.String())
			}
		})
	}
}

func TestCampusNetworkMustBeACIDR(t *testing.T) {
	setRequired(t)
	t.Setenv("AUTH_CAMPUS_CIDRS", "203.0.113.7")
	if _, err := load(); err == nil || !strings.Contains(err.Error(), "AUTH_CAMPUS_CIDRS") {
		t.Fatalf("got %v", err)
	}
}
