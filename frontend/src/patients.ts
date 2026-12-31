import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { keys, request, statuses, type PatientPage, type Status } from "./api";

export const statusList = Object.keys(statuses) as Status[];

/** Cache by the full worklist query and cancel obsolete requests through Fetch. */
export function usePatients(params: URLSearchParams) {
  const query = params.toString();
  return useQuery({
    queryKey: [...keys.list, query],
    queryFn: ({ signal }) =>
      request<PatientPage>("/patients?" + query, { signal }),
    placeholderData: keepPreviousData,
  });
}
