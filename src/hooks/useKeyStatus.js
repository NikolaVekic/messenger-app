import { useCallback, useEffect, useState } from "react";
import { bootstrapKeyState } from "../services/userService";

/**
 * Drives the key-recovery blocker. Returns:
 *   { status, recoveryBundle?, refresh }
 *
 *   status:
 *     "checking"        – initial state while we ping localStorage + Firestore
 *     "noauth"          – no signed-in user
 *     "ready"           – private key is available; app is usable
 *     "needs-recovery"  – server has a bundle; UI should ask for the code
 *     "needs-decision"  – no bundle on file; UI should ask "restore from
 *                          another device" or "start fresh"
 *     "error"           – the bootstrap call itself blew up
 */
export function useKeyStatus(user) {
  const [state, setState] = useState({ status: "checking" });

  const check = useCallback(async () => {
    if (!user?.uid) {
      setState({ status: "noauth" });
      return;
    }
    setState({ status: "checking" });
    try {
      const result = await bootstrapKeyState(user);
      setState(result);
    } catch (err) {
      setState({ status: "error", error: err.message || String(err) });
    }
  }, [user?.uid]);

  useEffect(() => {
    check();
  }, [check]);

  return { ...state, refresh: check };
}
