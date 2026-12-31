"""Exercise real PostgreSQL-backed pagination and concurrent search over HTTP."""

import argparse
import math
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter
from urllib.parse import urlencode
from uuid import uuid4

from smoke import call


def search(base, marker, *, page=1, size=8, status=None, sort="age"):
    params = {"q": marker, "page": page, "page_size": size, "sort": sort}
    if status:
        params["status"] = status
    return call(base, "/patients?" + urlencode(params))


def verify_pages(base, marker, expected_ids, *, size, status=None, sort="age"):
    observed = []
    for page in range(1, math.ceil(len(expected_ids) / size) + 1):
        data = search(base, marker, page=page, size=size, status=status, sort=sort)
        assert (data["total"], data["page"], data["page_size"]) == (len(expected_ids), page, size), data
        observed.extend(item["id"] for item in data["items"])
    assert observed == expected_ids, "Pagination skipped, repeated, or reordered records."


def exercise(base, patient_count, clients):
    marker = "Scale" + uuid4().hex
    records = []
    try:
        # Identical names and birth dates exercise the ID tie-breaker.
        for index in range(patient_count):
            status = "follow_up" if index % 3 == 0 else "active"
            patient = {
                "first_name": "Synthetic",
                "last_name": marker,
                "date_of_birth": "1980-01-01",
                "email": f"{marker.lower()}-{index}@example.com",
                "phone": "415-555-0188",
                "address": "Example City",
                "blood_type": "Unknown",
                "status": status,
                "conditions": [],
                "allergies": [],
            }
            result = call(base, "/patients", "POST", patient, status=201)
            records.append((result["id"], status))

        expected = [patient_id for patient_id, _ in records]
        follow_up = [patient_id for patient_id, status in records if status == "follow_up"]
        verify_pages(base, marker, expected, size=8)
        verify_pages(base, marker, expected, size=100, sort="name_desc")
        verify_pages(base, marker, follow_up, size=8, status="follow_up")
        empty = search(base, marker, page=math.ceil(patient_count / 8) + 1)
        assert empty["items"] == [] and empty["total"] == patient_count
        assert search(base, marker + "NoMatch")["total"] == 0

        total_requests = clients * 16

        def search_page(index):
            page = index % math.ceil(patient_count / 8) + 1
            status = "follow_up" if index % 2 else None
            matching = follow_up if status else expected
            offset = (page - 1) * 8
            started = perf_counter()
            data = search(base, marker, page=page, status=status)
            elapsed_ms = (perf_counter() - started) * 1000
            assert data["total"] == len(matching)
            assert [item["id"] for item in data["items"]] == matching[offset : offset + 8]
            return elapsed_ms

        started = perf_counter()
        with ThreadPoolExecutor(max_workers=clients) as pool:
            timings = sorted(pool.map(search_page, range(total_requests)))
        elapsed = perf_counter() - started
        p95 = timings[math.ceil(len(timings) * 0.95) - 1]
        print(f"Passed pagination, filtering and stable sorting with {patient_count} synthetic patients.")
        print(f"{total_requests} requests, {clients} concurrent clients, {total_requests / elapsed:.0f} req/s, p95 {p95:.1f} ms.")
    finally:
        for patient_id, _ in records:
            call(base, f"/patients/{patient_id}", "DELETE", status=204)

    assert search(base, marker)["total"] == 0
    print(f"Removed all {patient_count} temporary patients.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", nargs="?", default="http://127.0.0.1:5173/api")
    parser.add_argument("--patients", type=int, default=250)
    parser.add_argument("--clients", type=int, default=8)
    args = parser.parse_args()
    if args.patients < 101 or args.clients < 1:
        parser.error("--patients must be at least 101 and --clients must be positive.")
    exercise(args.base.rstrip("/"), args.patients, args.clients)
