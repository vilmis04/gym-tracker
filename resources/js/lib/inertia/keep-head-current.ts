import { router } from "@inertiajs/react";

/**
 * Updates the title and the other head tags after every visit. Inertia does
 * it on its `navigate` event, which a visit that replaces the page's history
 * entry never fires: switching the language, reloading a renamed session,
 * leaving a deleted exercise. An in-place client visit to the same page does
 * make it look at the head again.
 */
export function keepHeadCurrent() {
  let shownHead: string | undefined;
  const rememberHead = ({ detail: { page } }: PageEvent) => {
    shownHead = JSON.stringify(page.props.head);
  };
  const removeListeners = [
    router.on("navigate", rememberHead),
    router.on("clientVisit", rememberHead),
    router.on("success", ({ detail: { page } }) => {
      if (JSON.stringify(page.props.head) === shownHead) return;
      router.replace({
        preserveScroll: true,
        preserveState: true,
        preserveFlash: true,
      });
    }),
  ];

  return () => {
    for (const removeListener of removeListeners) removeListener();
  };
}

type PageEvent = {
  detail: { page: { props: Record<string, unknown> } };
};
