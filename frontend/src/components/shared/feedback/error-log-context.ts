import { createContext, useContext } from "react";

export const ErrorLogContext = createContext<((message: string) => void) | null>(null);

export function useErrorLog() {
  return useContext(ErrorLogContext);
}
