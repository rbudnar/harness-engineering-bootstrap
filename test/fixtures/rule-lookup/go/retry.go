package retry

func retry(attempt func() bool) {
	if !attempt() {
		attempt()
	}
}
