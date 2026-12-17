// src/components/ui/PageHeader.jsx
// Tiêu đề trang + mô tả — tái sử dụng cho mọi trang

const PageHeader = ({ icon, title, description, children }) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          {icon && <span className="text-xl text-blue-600">{icon}</span>}
          {title}
        </h1>
        {description && (
          <p className="text-sm text-slate-500 mt-1">{description}</p>
        )}
      </div>
      {/* Slot cho nút bấm, filter... */}
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
};

export default PageHeader;
