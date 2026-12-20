import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";

export function CancelRunDialog({
    onCancel,
    runId,
}: {
    readonly onCancel: () => Promise<void>;
    readonly runId: number;
}) {
    return (
        <AlertDialog>
            <AlertDialogTrigger data-variant="destructive">
                Cancel run
            </AlertDialogTrigger>
            <AlertDialogBackdrop />
            <AlertDialogContent>
                <div className="grid gap-1.5">
                    <AlertDialogTitle>Cancel run #{runId}?</AlertDialogTitle>
                    <AlertDialogDescription className="mt-0">
                        Running and waiting nodes are stopped. A cancelled run
                        cannot be resumed.
                    </AlertDialogDescription>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <AlertDialogClose>Keep running</AlertDialogClose>
                    <AlertDialogClose
                        action={onCancel}
                        data-agent-confirm={`Cancels run #${runId} and stops any remaining nodes`}
                        data-variant="destructive"
                        value="confirm"
                    >
                        Cancel run now
                    </AlertDialogClose>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    );
}
