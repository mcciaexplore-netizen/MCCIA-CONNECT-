import { Link, useNavigate, useParams } from 'react-router';
import { usePageData, useData } from '../../context/DataContext';
import CustomFormView from '../../components/forms/CustomFormView';
import FormGrid from '../../components/forms/FormGrid';
import ModuleForms from '../../components/forms/ModuleForms';
import DataState from '../../components/ui/DataState';
import EmptyState from '../../components/ui/EmptyState';
import { moduleColor } from '../../components/ui/ModuleBadge';

const HOME = '/admin/form-builder';

/**
 * /admin/form-builder: a card per module and per custom form (and "+ New form").
 * /admin/form-builder/module/:moduleId and /admin/form-builder/form/:formId: that one's editor, with "← All forms" and Delete.
 */
export default function FormBuilder() {
  const { modules, forms, mutate } = useData();
  const { moduleId, formId } = useParams();
  const navigate = useNavigate();
  const page = usePageData('forms');

  if (page.loading || page.error) return <DataState {...page}>{null}</DataState>;

  const module = moduleId ? modules.find((m) => m.id === moduleId) : undefined;
  const form = formId ? forms.find((f) => f.id === formId) : undefined;
  const editing = Boolean(moduleId || formId);

  // A module goes only while nothing was booked on it: the server refuses otherwise and its message is shown.
  const remove = async () => {
    const ok = module
      ? window.confirm(`Delete the module "${module.name}"? Its booking page, forms and slot settings are removed. A module that has bookings cannot be deleted (switch it off in Settings > Modules instead). This cannot be undone.`) &&
        (await mutate('/api/modules', 'DELETE', { id: module.id }, 'Module deleted'))
      : form &&
        window.confirm(`Delete the form "${form.name}"?${form.responseCount ? ` Its ${form.responseCount} response${form.responseCount === 1 ? '' : 's'} are deleted too.` : ''} Its link stops working. This cannot be undone.`) &&
        (await mutate('/api/forms', 'DELETE', { id: form.id }, 'Form deleted'));
    if (ok) navigate(HOME);
  };

  if (!editing)
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Form builder</h1>
            <p className="page-sub">Each module's questions, and blank forms of your own. Open a card to edit it. New modules are added in Settings.</p>
          </div>
        </div>
        <FormGrid />
      </div>
    );

  const name = module?.name ?? form?.name;
  return (
    <div>
      <Link to={HOME} className="mb-3 inline-block text-sm font-medium text-primary hover:underline">← All forms</Link>
      {!name ? (
        <div className="card">
          <EmptyState icon="alert" message="This form does not exist" hint="It may have been deleted." action={{ label: 'Back to all forms', onClick: () => navigate(HOME) }} />
        </div>
      ) : (
        <>
          <div className="page-header">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: module ? moduleColor(module) : form?.isActive ? 'var(--accent)' : 'var(--text-muted)' }} />
              <div className="min-w-0">
                <h1 className="page-title truncate">{name}</h1>
                <p className="page-sub">{module ? 'Module' : 'Custom form'}</p>
              </div>
              <button type="button" className="btn btn-danger ml-2 shrink-0" onClick={remove}>{module ? 'Delete module' : 'Delete form'}</button>
            </div>
          </div>
          {module ? <ModuleForms key={module.id} module={module} /> : form && <CustomFormView key={form.id} form={form} />}
        </>
      )}
    </div>
  );
}
