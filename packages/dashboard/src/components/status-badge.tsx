import {
    RUN_STATUS_FAILED,
    RUN_STATUS_RUNNING,
    RUN_STATUS_SUCCEEDED,
} from "../lib/constants.ts";
import { STATUS_TONES } from "./constants.ts";
import type { StatusTone } from "./constants.ts";

export function StatusBadge({ status }: { readonly status: string }) {
    let tone: StatusTone = STATUS_TONES.neutral;

    if (status === RUN_STATUS_FAILED) {
        tone = STATUS_TONES.failed;
    } else if (status === RUN_STATUS_RUNNING) {
        tone = STATUS_TONES.running;
    } else if (status === RUN_STATUS_SUCCEEDED) {
        tone = STATUS_TONES.succeeded;
    }

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium capitalize ${tone.badge}`}
        >
            <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${tone.dot}`}
            />
            {status}
        </span>
    );
}
