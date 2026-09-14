"use client";
import { createContext } from "react";

// UI-only context. Preview authentication is enforced separately on the server.
export const PreviewContext = createContext(false);
