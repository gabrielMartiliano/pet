export function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="patient-section">
      <h2 className="patient-section-title">
        {icon}
        {title}
      </h2>

      {children}
    </section>
  );
}