import { readData } from "./api-response";
import { workspaceFetch } from "@/auth/session";
export type EmployeeRecord = {
  id: string;
  offerId: string | null;
  candidateId: string;
  applicationId: string;
  fullName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  location: string;
  joiningDate: string;
  createdAt: string;
  createdBy: string;
  version: number;
  updatedAt: string;
  updatedBy: string | null;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
};
async function request(path: string, signal: AbortSignal) {
  const response = await workspaceFetch(
    (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(
      /\/$/,
      "",
    ) +
      "/api/employees" +
      path,
    {
      signal,
    },
  );
  return readData(response);
}
export function listEmployees(
  page: number,
  signal: AbortSignal,
): Promise<{ employees: EmployeeRecord[]; hasMore: boolean }> {
  return request("?page=" + page, signal);
}
export function getEmployee(
  id: string,
  signal: AbortSignal,
): Promise<{ employee: EmployeeRecord }> {
  return request("/" + encodeURIComponent(id), signal);
}
