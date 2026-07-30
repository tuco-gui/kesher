const statusConfig = {
  ativo: { label: "Ativo", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  pausado: { label: "Pausado", className: "bg-amber-50 text-amber-700 border-amber-200" },
  inativo: { label: "Inativo", className: "bg-red-50 text-red-700 border-red-200" },
};

export default function StatusBadge({ status }) {
  const config = statusConfig[status] || statusConfig.inativo;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${config.className}`}>
      {config.label}
    </span>
  );
}