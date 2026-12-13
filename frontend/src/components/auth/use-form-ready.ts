"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function useFormReady() {
  return useSyncExternalStore(subscribe, clientReady, serverReady);
}
