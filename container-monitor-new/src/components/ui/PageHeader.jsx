// src/components/ui/PageHeader.jsx
// Thẻ tiêu đề trang hợp nhất — đồng bộ ngôn ngữ thiết kế với SensorPage trên toàn hệ thống
import React from 'react';

const PageHeader = ({ icon, title, description, badge, children }) => {
  const renderIcon = () => {
    if (!icon) return null;
    if (React.isValidElement(icon)) {
      return React.cloneElement(icon, {
        className: icon.props?.className || 'size-5',
      });
    }
    if (typeof icon === 'function' || typeof icon === 'object') {
      const IconComp = icon;
      return <IconComp className="size-5" />;
    }
    return icon;
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-4 sm:px-5 shadow-2xs">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          {icon && (
            <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-blue-200/80 bg-blue-50 text-blue-600 dark:text-blue-400">
              {renderIcon()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
                {title}
              </h1>
              {badge}
            </div>
            {description && (
              <p className="mt-0.5 text-xs sm:text-[13px] text-slate-500">{description}</p>
            )}
          </div>
        </div>

        {/* Cụm nút hành động bên phải */}
        {children && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{children}</div>
        )}
      </div>
    </div>
  );
};

export default PageHeader;
