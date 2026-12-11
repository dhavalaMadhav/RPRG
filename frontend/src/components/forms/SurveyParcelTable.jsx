import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { mastersApi } from '../../services/masters.api.js';
import { Input, Select } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';
import { EXTENT_UNIT_OPTIONS } from '../../constants/index.js';

function ParcelRow({ row, index, onChange, onRemove, canRemove, states }) {
  const { data: districts = [] } = useQuery({
    queryKey: ['locations', 'DISTRICT', row.stateId],
    queryFn: () => mastersApi.listLocations({ level: 'DISTRICT', parentId: row.stateId }),
    enabled: Boolean(row.stateId),
  });

  const { data: mandals = [] } = useQuery({
    queryKey: ['locations', 'MANDAL', row.districtId],
    queryFn: () => mastersApi.listLocations({ level: 'MANDAL', parentId: row.districtId }),
    enabled: Boolean(row.districtId),
  });

  const { data: villages = [] } = useQuery({
    queryKey: ['locations', 'VILLAGE', row.mandalId],
    queryFn: () => mastersApi.listLocations({ level: 'VILLAGE', parentId: row.mandalId }),
    enabled: Boolean(row.mandalId),
  });

  const setField = (patch) => onChange(index, { ...row, ...patch });

  return (
    <div className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-ink-secondary uppercase tracking-wide">
          Land Parcel #{index + 1}
        </span>
        {canRemove && (
          <Button variant="ghost" size="sm" onClick={() => onRemove(index)}>
            <Trash2 className="w-3.5 h-3.5 text-danger" />
            Remove Row
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2">
          <Input
            label="Property Details"
            value={row.propertyDetails || ''}
            onChange={(e) => setField({ propertyDetails: e.target.value })}
            placeholder="e.g. Dry agricultural land / Plot No. 12"
          />
        </div>
        <Input
          label="Extent"
          value={row.extent ?? ''}
          onChange={(e) => setField({ extent: e.target.value.replace(/[^0-9.]/g, '') })}
          placeholder="e.g. 2.50"
        />
        <Select
          label="Extent Unit"
          value={row.extentUnit || 'ACRES'}
          onChange={(e) => setField({ extentUnit: e.target.value })}
          options={EXTENT_UNIT_OPTIONS}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Input
          label="Sy. No. (Survey Number)"
          value={row.surveyNumber || ''}
          onChange={(e) => setField({ surveyNumber: e.target.value })}
          placeholder="e.g. 125/2A"
        />
        <Select
          label="State"
          placeholder="Select State"
          value={row.stateId || ''}
          onChange={(e) =>
            setField({
              stateId: e.target.value || null,
              districtId: null,
              mandalId: null,
              villageId: null,
            })
          }
          options={states.map((s) => ({ value: s._id, label: s.name }))}
        />
        <Select
          label="District"
          placeholder="Select District"
          disabled={!row.stateId}
          value={row.districtId || ''}
          onChange={(e) =>
            setField({
              districtId: e.target.value || null,
              mandalId: null,
              villageId: null,
            })
          }
          options={districts.map((d) => ({ value: d._id, label: d.name }))}
        />
        <Select
          label="Mandal/Taluq"
          placeholder="Select Mandal"
          disabled={!row.districtId}
          value={row.mandalId || ''}
          onChange={(e) =>
            setField({
              mandalId: e.target.value || null,
              villageId: null,
            })
          }
          options={mandals.map((m) => ({ value: m._id, label: m.name }))}
        />
        <Select
          label="Village"
          placeholder="Select Village"
          disabled={!row.mandalId}
          value={row.villageId || ''}
          onChange={(e) => setField({ villageId: e.target.value || null })}
          options={villages.map((v) => ({ value: v._id, label: v.name }))}
        />
      </div>
    </div>
  );
}

export function SurveyParcelTable({ parcels = [], onChange }) {
  const { data: states = [] } = useQuery({
    queryKey: ['locations', 'STATE'],
    queryFn: () => mastersApi.listLocations({ level: 'STATE' }),
  });

  const addRow = () => {
    onChange([
      ...parcels,
      {
        propertyDetails: '',
        extent: '',
        extentUnit: 'ACRES',
        surveyNumber: '',
        stateId: null,
        districtId: null,
        mandalId: null,
        villageId: null,
      },
    ]);
  };

  const updateRow = (idx, next) => {
    onChange(parcels.map((r, i) => (i === idx ? next : r)));
  };

  const removeRow = (idx) => {
    onChange(parcels.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      {parcels.map((row, idx) => (
        <ParcelRow
          key={idx}
          row={row}
          index={idx}
          onChange={updateRow}
          onRemove={removeRow}
          canRemove={parcels.length > 1}
          states={states}
        />
      ))}
      <Button variant="secondary" size="sm" onClick={addRow}>
        <Plus className="w-4 h-4" />
        Add Survey / Land Row
      </Button>
    </div>
  );
}
