export default function OpsEmptyState({ title, description, action }) {
  return (
    <div className="flex flex-col items-start gap-3 px-1 py-6">
      <div>
        <p className="text-body-md font-medium text-fg-primary">{title}</p>
        {description ? (
          <p className="mt-1 max-w-xl text-body-sm text-fg-secondary">{description}</p>
        ) : null}
      </div>
      {action || null}
    </div>
  );
}
