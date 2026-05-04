import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Play, Eye, Users as UsersIcon, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { supabase, type Challenge, type Room } from "@/lib/supabase";

export const Route = createFileRoute("/rooms")({
  head: () => ({ meta: [{ title: "Rooms - ChallengeX" }] }),
  component: RoomsPage,
});

interface RoomWithExtras extends Room {
  challenge_title?: string | null;
  participants: { user_id: string; username: string | null; full_name: string | null }[];
}

function RoomsPage() {
  const { profile } = useAuth();
  const [rooms, setRooms] = useState<RoomWithExtras[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [busy, setBusy] = useState(false);

  const challengeMap = useMemo(() => {
    const m = new Map<string, string>();
    challenges.forEach((c) => m.set(c.id, c.title));
    return m;
  }, [challenges]);

  const load = async () => {
    const [{ data: rs }, { data: cs }] = await Promise.all([
      supabase.from("rooms").select("*").order("created_at", { ascending: false }).limit(50),
      supabase.from("challenges").select("*").order("title"),
    ]);
    const cList = (cs as Challenge[]) || [];
    setChallenges(cList);
    const rList = (rs as Room[]) || [];

    if (rList.length === 0) {
      setRooms([]);
      return;
    }
    // load participants for these rooms
    const ids = rList.map((r) => r.id);
    const { data: parts } = await supabase
      .from("room_participants")
      .select("room_id, user_id")
      .in("room_id", ids);
    const userIds = Array.from(new Set((parts || []).map((p) => p.user_id)));
    const { data: users } =
      userIds.length > 0
        ? await supabase.from("users").select("id, username, full_name").in("id", userIds)
        : { data: [] as { id: string; username: string | null; full_name: string | null }[] };
    const userMap = new Map((users || []).map((u) => [u.id, u]));

    const cMap = new Map(cList.map((c) => [c.id, c.title]));
    setRooms(
      rList.map((r) => ({
        ...r,
        challenge_title: r.challenge_id ? (cMap.get(r.challenge_id) ?? null) : null,
        participants: (parts || [])
          .filter((p) => p.room_id === r.id)
          .map((p) => {
            const u = userMap.get(p.user_id);
            return {
              user_id: p.user_id,
              username: u?.username ?? null,
              full_name: u?.full_name ?? null,
            };
          }),
      })),
    );
  };

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    if (!name.trim() || !profile) return;
    setBusy(true);
    try {
      const { data } = await supabase
        .from("rooms")
        .insert({
          name: name.trim(),
          status: "waiting",
          created_by: profile.id,
          challenge_id: challengeId || null,
          max_players: 8,
        })
        .select("*")
        .maybeSingle();
      if (data) {
        await supabase.from("room_participants").insert({ room_id: data.id, user_id: profile.id });
      }
      setName("");
      setChallengeId("");
      setShowCreate(false);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const join = async (roomId: string) => {
    if (!profile) return;
    await supabase
      .from("room_participants")
      .upsert({ room_id: roomId, user_id: profile.id }, { onConflict: "room_id,user_id" });
    await load();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Rooms</h1>
          <p className="text-sm text-muted-foreground">Real-time challenge battles.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 rounded-[10px] bg-primary px-4 py-2 text-sm font-display font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Create Room
        </button>
      </div>

      {rooms.length === 0 ? (
        <div className="surface-card grid place-items-center p-12 text-center">
          <UsersIcon className="mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No active rooms. Create one to start a battle.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rooms.map((r) => {
            const live = r.status === "active" || r.status === "live";
            const joined = profile && r.participants.some((p) => p.user_id === profile.id);
            return (
              <div key={r.id} className="surface-card p-5">
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <h3 className="font-display text-lg font-semibold">{r.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {r.challenge_title ?? "No challenge attached"} - {r.participants.length}/
                      {r.max_players ?? 8} players
                    </p>
                  </div>
                  <span
                    className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                    style={{
                      color: live ? "var(--color-secondary)" : "var(--color-streak)",
                      backgroundColor: live
                        ? "color-mix(in oklab, var(--color-secondary) 15%, transparent)"
                        : "color-mix(in oklab, var(--color-streak) 15%, transparent)",
                    }}
                  >
                    {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
                    {live ? "Live" : "Waiting"}
                  </span>
                </div>

                <div className="mb-4 flex -space-x-2">
                  {r.participants.slice(0, 5).map((p) => {
                    const display = p.full_name || p.username || "?";
                    return (
                      <div
                        key={p.user_id}
                        title={display}
                        className="grid h-7 w-7 place-items-center rounded-full bg-primary/30 font-display text-[11px] font-semibold"
                        style={{ border: "2px solid var(--color-card)" }}
                      >
                        {display[0]?.toUpperCase()}
                      </div>
                    );
                  })}
                  {r.participants.length > 5 && (
                    <div
                      className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground"
                      style={{ border: "2px solid var(--color-card)" }}
                    >
                      +{r.participants.length - 5}
                    </div>
                  )}
                  {r.participants.length === 0 && (
                    <span className="text-xs text-muted-foreground">No players yet</span>
                  )}
                </div>

                <button
                  onClick={() => !live && !joined && join(r.id)}
                  disabled={!!live || !!joined}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-[10px] py-2 text-sm font-display font-semibold transition-colors disabled:opacity-70"
                  style={{
                    backgroundColor: live
                      ? "color-mix(in oklab, var(--color-secondary) 18%, transparent)"
                      : "var(--color-primary)",
                    color: live ? "var(--color-secondary)" : "var(--color-primary-foreground)",
                  }}
                >
                  {live ? (
                    <>
                      <Eye className="h-4 w-4" /> Watch
                    </>
                  ) : joined ? (
                    <>Joined</>
                  ) : (
                    <>
                      <Play className="h-4 w-4" /> Join
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-4"
          onClick={() => setShowCreate(false)}
        >
          <div className="surface-card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Create a room</h3>
              <button onClick={() => setShowCreate(false)} className="text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  Room name
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Friday squad"
                  className="w-full rounded-[10px] bg-muted px-3 py-2.5 text-sm outline-none"
                  style={{ border: "0.5px solid var(--color-border)" }}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  Challenge
                </span>
                <select
                  value={challengeId}
                  onChange={(e) => setChallengeId(e.target.value)}
                  className="w-full rounded-[10px] bg-muted px-3 py-2.5 text-sm outline-none"
                  style={{ border: "0.5px solid var(--color-border)" }}
                >
                  <option value="">Pick a challenge</option>
                  {challenges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} (+{c.points_reward})
                    </option>
                  ))}
                </select>
              </label>

              <button
                onClick={create}
                disabled={busy || !name.trim()}
                className="mt-2 w-full rounded-[10px] bg-primary py-2.5 text-sm font-display font-semibold text-primary-foreground disabled:opacity-50"
              >
                {busy ? "Creating..." : "Create Room"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
