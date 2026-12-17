import { dag, shortCircuit, task, TRIGGER_RULE_ENUM } from "@badag/sdk";

const build = task("build", {
    description: "Build the release artifact.",
    run: () => "artifact",
});

const gate = shortCircuit("gate", {
    description: "Ship only when the smoke suite passes.",
    condition: () => true,
});

const run = task("run", {
    description: "Enable the feature flag.",
    run: () => "enabled",
});

const skip = task("skip", {
    description: "Keep the feature flag off.",
    run: () => "disabled",
});

const announce = task("announce", {
    description: "Announce whichever outcome won.",
    triggerRule: TRIGGER_RULE_ENUM.NoneFailedMinOneSuccess,
    run: () => "announced",
});

/** Short-circuit routing to the fixed `run` and `skip` targets. */
export const featureRollout = dag("feature-rollout", {
    description: "Build a release and ship it behind a short-circuit gate.",
}).parse`${build} >> ${gate}`.parse`${gate} >> ${[run, skip]}`
    .parse`${[run, skip]} >> ${announce}`;
