import { CircleAlert } from "lucide-react";

interface FieldMessageProps {
  id: string;
  message?: string | undefined;
}

export function FieldMessage({ id, message }: FieldMessageProps) {
  if (!message) {
    return null;
  }

  return (
    <p
      className="text-destructive mt-1.5 flex items-start gap-1.5 text-xs leading-5"
      id={id}
      role="alert"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5" />
      {message}
    </p>
  );
}
