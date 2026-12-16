export interface Throttle {
  /**
   * Runs the callback now if it hasn't run within the interval, else once
   * when the interval is over (however often it is requested meanwhile).
   */
  request: () => void;
  /** Drops a run still waiting for the interval to end. */
  cancel: () => void;
}
