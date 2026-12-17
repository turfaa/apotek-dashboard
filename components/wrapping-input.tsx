import { cn } from "@/lib/utils"

export interface WrappingInputProps {
    value: string
    onChange: (event: { target: { value: string } }) => void
    "aria-label"?: string
}

// A one-line text field that wraps and grows instead of cutting off long
// text. Line breaks can't be typed or pasted into the value.
//
// The hidden copy of the text gives the grid its height and the textarea
// fills it: no measuring, and it works in browsers without `field-sizing`.
export function WrappingInput({
    value,
    onChange,
    "aria-label": ariaLabel,
}: WrappingInputProps): React.ReactElement {
    const text =
        "col-start-1 row-start-1 w-full min-w-0 whitespace-pre-wrap rounded-md border px-3 py-1.5 text-sm leading-5 [overflow-wrap:anywhere]"
    return (
        <div className="grid min-h-9 w-full">
            <div aria-hidden className={cn(text, "invisible border-transparent")}>
                {value}{" "}
            </div>
            <textarea
                rows={1}
                value={value}
                aria-label={ariaLabel}
                onChange={(e) =>
                    onChange({
                        target: {
                            value: e.target.value.replace(/\s*[\r\n]+\s*/g, " "),
                        },
                    })
                }
                onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                    }
                }}
                className={cn(
                    text,
                    "h-full resize-none overflow-hidden border-input bg-transparent text-foreground shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                )}
            />
        </div>
    )
}
