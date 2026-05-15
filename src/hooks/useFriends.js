import { useEffect, useMemo, useState } from "react";
import {
  listenBlocks,
  listenFriends,
  listenIncomingRequests,
  listenOutgoingRequests,
} from "../services/friendService";

export function useFriends(uid) {
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(Boolean(uid));

  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    const unsub = listenFriends(uid, (list) => {
      setFriends(list);
      setLoading(false);
    });
    return unsub;
  }, [uid]);

  const sorted = useMemo(
    () =>
      [...friends].sort((a, b) =>
        (a.displayName || "").localeCompare(b.displayName || ""),
      ),
    [friends],
  );

  return { friends: sorted, loading };
}

export function useBlocks(uid) {
  const [blocks, setBlocks] = useState([]);
  useEffect(() => {
    if (!uid) return;
    const unsub = listenBlocks(uid, setBlocks);
    return unsub;
  }, [uid]);
  return blocks;
}

export function useFriendRequests(uid) {
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);

  useEffect(() => {
    if (!uid) return;
    const u1 = listenIncomingRequests(uid, setIncoming);
    const u2 = listenOutgoingRequests(uid, setOutgoing);
    return () => {
      u1?.();
      u2?.();
    };
  }, [uid]);

  return { incoming, outgoing };
}
