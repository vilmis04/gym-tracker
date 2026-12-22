import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { z } from "zod";

import type { AppClient } from "./app-client.mts";
import type { AppRequest, Measurement } from "./load.types.mts";

/** The kind of the request the epic budgets: p95 under 300 ms. */
export const LOG_SET_KIND = "log a set";

const HOME_PATH = "/lt/dashboard";
const EXERCISE_COUNT = 5;
/** Sets between two loads of the session page, as a phone waking up does. */
const SETS_PER_PAGE_LOAD = 4;

/**
 * Someone at the gym: opens Home, starts a session with a few exercises,
 * then logs a set, looks at the session or the progress page, and rests,
 * until `endsAt`. The session is cancelled at the end, so it counts nowhere.
 */
export async function trainUntil({
  client,
  endsAt,
  pauseMs,
  onMeasured,
}: {
  client: AppClient;
  /** A `performance.now()` time. */
  endsAt: number;
  pauseMs: number;
  onMeasured: (measurement: Measurement) => void;
}): Promise<void> {
  const request = async (kind: string, appRequest: AppRequest) => {
    const { status, text, durationMs } = await client.send(appRequest);
    if (status !== 200) {
      throw new Error(
        `${kind}: ${appRequest.method} ${appRequest.path} answered ${status}`,
      );
    }
    onMeasured({ kind, durationMs });
    return text;
  };
  const act = async <Schema extends z.ZodType>(
    kind: string,
    appRequest: AppRequest,
    schema: Schema,
  ): Promise<z.output<Schema>> => {
    const answer = JSON.parse(await request(kind, appRequest));
    return schema.parse(resultSchema.parse(answer).data);
  };

  const userId = readUserId(
    await request("Home", { method: "GET", path: HOME_PATH }),
  );
  const session = await act(
    "start a session",
    {
      method: "POST",
      path: "/actions/sessions",
      body: {
        title: "Load test",
        location: "",
        status: "active",
        buddyIds: [],
      },
    },
    idSchema,
  );
  const sessionPath = `/lt/sessions/${session.id}`;

  try {
    const { exercises } = await act(
      "exercise suggestions",
      { method: "GET", path: "/actions/exercises/suggestions?locale=lt" },
      z.object({ exercises: z.array(idSchema).min(1) }),
    );
    const sessionExerciseIds: string[] = [];
    for (const { id } of exercises.slice(0, EXERCISE_COUNT)) {
      const added = await act(
        "add an exercise",
        {
          method: "POST",
          path: `/actions/sessions/${session.id}/exercises`,
          body: { exerciseId: id },
        },
        idSchema,
      );
      sessionExerciseIds.push(added.id);
    }

    for (let setCount = 0; performance.now() < endsAt; setCount++) {
      const sessionExerciseId =
        sessionExerciseIds[setCount % sessionExerciseIds.length];
      await act(
        LOG_SET_KIND,
        {
          method: "POST",
          path: `/actions/session-exercises/${sessionExerciseId}/sets`,
          body: {
            id: randomUUID(),
            participantId: userId,
            weightKg: "60",
            reps: 8,
          },
        },
        z.unknown(),
      );
      if (setCount % SETS_PER_PAGE_LOAD === 1) {
        await request("session page", { method: "GET", path: sessionPath });
        await request("last attempts", {
          method: "GET",
          path: `/actions/sessions/${session.id}/last-attempts`,
        });
      }
      if (setCount % SETS_PER_PAGE_LOAD === 3) {
        await request("progress page", { method: "GET", path: "/lt/progress" });
      }
      // Nobody rests exactly as long as the others.
      await sleep(pauseMs * (0.5 + Math.random()));
    }
  } finally {
    await client.send({
      method: "POST",
      path: `/actions/sessions/${session.id}/status`,
      body: { status: "cancelled" },
    });
  }
}

// What `support/result` answers.
const resultSchema = z.object({ ok: z.literal(true), data: z.unknown() });

const idSchema = z.object({ id: z.string() });

const homePropsSchema = z.object({
  props: z.object({ auth: z.object({ user: idSchema }) }),
});

// `<script data-page="app" type="application/json">{"component":"Home",…}</script>`
const PAGE_DATA_REGEX = /<script data-page[^>]*>(.*?)<\/script>/s;

const readUserId = (html: string): string => {
  const pageData = PAGE_DATA_REGEX.exec(html)?.[1];
  if (pageData === undefined) throw new Error("Home has no page data");
  return homePropsSchema.parse(JSON.parse(pageData)).props.auth.user.id;
};
