import React, { useEffect, useState } from 'react';
import { PhoneCall, Search, Trash2, X } from 'lucide-react';
import {
  deleteCallRequest,
  fetchCallRequests,
  updateCallRequestStatus,
} from '../services/callRequestsApi';

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'completed', label: 'Completed' },
];

const formatDateTime = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const CallManagementSection = ({ access, reloadSignal }) => {
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [callRequests, setCallRequests] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [localReload, setLocalReload] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!access) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    fetchCallRequests({
      access,
      search: searchQuery,
      status: statusFilter,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setCallRequests(data.results);
          setTotalCount(data.count);
        }
      })
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Call requests could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [access, searchQuery, statusFilter, reloadSignal, localReload]);

  const handleStatusChange = async (requestItem, nextStatus) => {
    if (requestItem.status === nextStatus) return;
    setBusyId(requestItem.id);
    setError('');
    setNotice('');
    try {
      const updated = await updateCallRequestStatus({
        access,
        id: requestItem.id,
        status: nextStatus,
      });
      setCallRequests((current) => {
        if (statusFilter && updated.status !== statusFilter) {
          return current.filter((item) => item.id !== updated.id);
        }
        return current.map((item) => (item.id === updated.id ? updated : item));
      });
      if (statusFilter && updated.status !== statusFilter) {
        setTotalCount((count) => Math.max(0, count - 1));
      }
      setNotice(
        `Marked ${updated.name}'s call request as ${updated.status_display}.`,
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Could not update call request status.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (requestItem) => {
    setBusyId(requestItem.id);
    setError('');
    setNotice('');
    try {
      await deleteCallRequest({ access, id: requestItem.id });
      setCallRequests((current) =>
        current.filter((item) => item.id !== requestItem.id),
      );
      setTotalCount((count) => Math.max(0, count - 1));
      setNotice(`Removed call request from ${requestItem.name}.`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Could not delete call request.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="call-requests"
      className="dashboard-calls-section"
      aria-labelledby="dashboard-calls-title"
    >
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Customer callbacks</span>
          <h2 id="dashboard-calls-title">Call management</h2>
        </div>
        <span className="dashboard-recent-caption">
          {totalCount} {totalCount === 1 ? 'request' : 'requests'}
        </span>
      </div>

      <div className="dashboard-calls-toolbar">
        <div className="dashboard-calls-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search call requests"
            placeholder="Search by name, phone, or message…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              className="dashboard-calls-clear"
              onClick={() => setSearchInput('')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="dashboard-calls-filters" role="group" aria-label="Filter by status">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.value || 'all'}
              type="button"
              className={`dashboard-filter-pill ${statusFilter === option.value ? 'active' : ''}`}
              onClick={() => setStatusFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
          <button
            type="button"
            className="dashboard-refresh"
            onClick={() => setLocalReload((count) => count + 1)}
            disabled={isLoading}
          >
            {isLoading ? 'Loading…' : 'Reload'}
          </button>
        </div>
      </div>

      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {notice && <p className="dashboard-calls-notice" role="status">{notice}</p>}

      {isLoading && !callRequests.length ? (
        <p className="dashboard-loading" role="status">Loading call requests…</p>
      ) : callRequests.length ? (
        <div className="dashboard-table-wrap">
          <table className="dashboard-table dashboard-calls-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Message</th>
                <th>Requested</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {callRequests.map((item) => {
                const tel = item.phone_number.replace(/[^\d+]/g, '');
                const isBusy = busyId === item.id;
                return (
                  <tr key={item.id}>
                    <td><strong>{item.name}</strong></td>
                    <td>
                      {tel ? (
                        <a className="dashboard-call-phone" href={`tel:${tel}`}>
                          <PhoneCall size={14} aria-hidden="true" />
                          {item.phone_number}
                        </a>
                      ) : (
                        item.phone_number
                      )}
                    </td>
                    <td className="dashboard-call-message">{item.message}</td>
                    <td>
                      <time dateTime={item.created_at}>
                        {formatDateTime(item.created_at)}
                      </time>
                    </td>
                    <td>
                      <span className={`dashboard-call-status status-${item.status}`}>
                        {item.status_display || item.status}
                      </span>
                    </td>
                    <td>
                      <div className="dashboard-call-actions">
                        <select
                          aria-label={`Update status for ${item.name}`}
                          value={item.status}
                          disabled={isBusy}
                          onChange={(event) => handleStatusChange(item, event.target.value)}
                        >
                          <option value="pending">Pending</option>
                          <option value="contacted">Contacted</option>
                          <option value="completed">Completed</option>
                        </select>
                        <button
                          type="button"
                          className="dashboard-call-delete"
                          disabled={isBusy}
                          onClick={() => handleDelete(item)}
                          aria-label={`Delete call request from ${item.name}`}
                          title="Delete call request"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="dashboard-empty">No call requests match the current filter.</p>
      )}
    </section>
  );
};

export default CallManagementSection;
