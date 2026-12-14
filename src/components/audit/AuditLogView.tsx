import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import { toDhakaDateString } from '../../utils/timeUtils';
import { Shield, Search, Filter, Download, Clock } from 'lucide-react';

export const AuditLogView: React.FC = () => {
  const { auditLogs } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<'all' | 'task' | 'project' | 'user' | 'rate' | 'bu' | 'holiday'>('all');

  const filteredLogs = useMemo(() => {
    let list = [...auditLogs];
    if (entityFilter !== 'all') {
      list = list.filter(l => l.entity === entityFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        l =>
          l.field.toLowerCase().includes(q) ||
          l.changedBy.toLowerCase().includes(q) ||
          l.oldValue.toLowerCase().includes(q) ||
          l.newValue.toLowerCase().includes(q) ||
          l.entityId.toLowerCase().includes(q)
      );
    }
    return list;
  }, [auditLogs, entityFilter, searchQuery]);

  const handleExportExcel = () => {
    exportToExcel(filteredLogs, `audit_log_${toDhakaDateString()}`);
  };

  const handleExportCSV = () => {
    exportToCSV(filteredLogs, `audit_log_${toDhakaDateString()}`);
  };

  return (
    <div className="space-y-6">
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-600" />
            Portal Audit Trail & Change Log
          </h2>
          <p className="text-xs text-slate-500">
            Immutable log tracking billable overrides, project status transitions, rate modifications and role changes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Entity Type:
          </label>
          <select
            value={entityFilter}
            onChange={e => setEntityFilter(e.target.value as any)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">All Entities</option>
            <option value="task">Tasks</option>
            <option value="project">Projects</option>
            <option value="rate">Billing Rates</option>
            <option value="user">Users & Roles</option>
            <option value="bu">Business Units</option>
            <option value="holiday">Holidays</option>
          </select>
        </div>

        <div className="relative min-w-[240px]">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by modifier, field, or value..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Timestamp (Dhaka)</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-4">Entity ID</th>
                <th className="py-3 px-4">Field Changed</th>
                <th className="py-3 px-4">Old Value</th>
                <th className="py-3 px-4">New Value</th>
                <th className="py-3 px-4">Changed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    No audit records match your search.
                  </td>
                </tr>
              ) : (
                filteredLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {log.changedAt}
                    </td>
                    <td className="py-3 px-4 uppercase font-semibold text-indigo-700">
                      {log.entity}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {log.entityId}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {log.field}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400 line-through">
                      {log.oldValue || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {log.newValue}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                      {log.changedBy}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
