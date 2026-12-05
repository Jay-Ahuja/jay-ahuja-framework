# Fixture app
A minimal app that the weekly harness smoke test (`tests/template/harness-smoke.sh`) overlays on a fresh
`create-next-app`, before applying `docs/reference/` exactly as its README says. If the reference harness stops
working with the latest Next.js, that test fails first.
