package retry

import "testing"

// RULE: Retry a failed operation at most once.
func TestRetryLimit(t *testing.T) {
	calls := 0
	retry(func() bool { calls++; return false })
	if calls != 2 {
		t.Fatalf("got %d calls, want 2", calls)
	}
}
