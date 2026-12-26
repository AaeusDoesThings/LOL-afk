import { useEffect, useState } from "react";
import { StateConnection, Status } from "./connection";
import type { Pairing } from "./storage";
import { AppState } from "react-native";

export function useRemote(pairing: Pairing) {
  const [state, setState] = useState<any>(null);
  const [status, setStatus] = useState<Status>("connecting");

  useEffect(() => {
    const conn = new StateConnection(pairing, setState, setStatus);
    conn.start();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        conn.stop();
        conn.start();
      }
    });
    return () => {
      sub.remove();
      conn.stop();
    };
  }, [pairing.address, pairing.token]);

  return { state, status };
}
