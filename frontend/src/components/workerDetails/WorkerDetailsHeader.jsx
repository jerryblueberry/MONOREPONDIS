import { useState } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { Badge } from '../ui/badge';
import { StatusValue } from '../admin/RecordCard';

const initialsOf = (firstName, lastName) => {
  const initials = `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();
  return initials || 'W';
};

const photoUrlOf = (workerData) => {
  const fromUser = workerData?.user?.profilePicture || workerData?.user?.profilepicture;
  if (fromUser) return fromUser;
  const image = workerData?.profileImage;
  if (!image) return '';
  if (typeof image === 'string') return image;
  return image.url || '';
};

const WorkerDetailsHeader = ({ workerData }) => {
  const [photoFailed, setPhotoFailed] = useState(false);

  if (!workerData) return null;

  const firstName = workerData.user?.firstName || '';
  const lastName = workerData.user?.lastName || '';
  const name = `${firstName} ${lastName}`.trim() || 'Worker';
  const photo = photoUrlOf(workerData);
  const email = workerData.user?.email || '';
  const phone = workerData.user?.phone || '';
  const suburb = workerData.availability?.suburb || '';
  const travelKm = workerData.availability?.kmWillingToTravel;
  const rate = workerData.expectedHourlyRate;
  const certCount = workerData.certifications?.length || 0;
  const refCount = workerData.references?.length || 0;
  const workCount = workerData.workHistory?.length || 0;
  const completeness = workerData.profileCompleteness?.percentage;

  const contact = [
    email ? { key: 'email', icon: Mail, value: email, href: `mailto:${email}` } : null,
    phone ? { key: 'phone', icon: Phone, value: phone, href: `tel:${phone}` } : null,
    suburb ? { key: 'suburb', icon: MapPin, value: suburb } : null,
  ].filter(Boolean);

  return (
    <header className="flex flex-col gap-4 border-b border-border-default pb-5 sm:flex-row sm:items-center sm:gap-5">
      <span
        className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg-brand-subtle text-body-md font-medium text-fg-brand sm:size-[4.5rem]"
        aria-hidden={!photo || photoFailed}
      >
        {photo && !photoFailed ? (
          <img
            src={photo}
            alt=""
            className="size-full object-cover"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          initialsOf(firstName, lastName)
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="truncate text-display-xs font-semibold text-fg-primary">{name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand" size="lg">Worker</Badge>
                <StatusValue value={workerData.verificationStatus?.overall || 'Unverified'} />
                {completeness != null ? (
                  <Badge
                    variant="gray"
                    size="lg"
                    className="tabular-nums"
                    title="Profile completeness from required worker profile sections"
                  >
                    Profile {completeness}%
                  </Badge>
                ) : null}
              </div>
            </div>

            {contact.length ? (
              <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {contact.map((item) => {
                  const Icon = item.icon;
                  const className = 'inline-flex min-w-0 max-w-full items-center gap-1.5 text-body-sm text-fg-secondary';
                  const content = (
                    <>
                      <Icon className="h-4 w-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
                      <span className="truncate">{item.value}</span>
                    </>
                  );
                  return (
                    <li key={item.key} className="min-w-0">
                      {item.href ? (
                        <a
                          href={item.href}
                          className={`${className} rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]`}
                        >
                          {content}
                        </a>
                      ) : (
                        <span className={className}>{content}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 lg:justify-end">
            <div className="flex items-baseline gap-1.5">
              <dt className="text-body-sm text-fg-secondary">Certs</dt>
              <dd className="text-body-md font-semibold tabular-nums text-fg-primary">{certCount}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-body-sm text-fg-secondary">Refs</dt>
              <dd className="text-body-md font-semibold tabular-nums text-fg-primary">{refCount}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-body-sm text-fg-secondary">Work</dt>
              <dd className="text-body-md font-semibold tabular-nums text-fg-primary">{workCount}</dd>
            </div>
            {rate != null ? (
              <div className="flex items-baseline gap-1.5">
                <dt className="text-body-sm text-fg-secondary">Rate</dt>
                <dd className="text-body-md font-semibold tabular-nums text-fg-primary">
                  ${Number(rate).toFixed(0)}/hr
                </dd>
              </div>
            ) : null}
            {travelKm != null && travelKm !== '' ? (
              <div className="flex items-baseline gap-1.5">
                <dt className="text-body-sm text-fg-secondary">Travel</dt>
                <dd className="text-body-md font-semibold tabular-nums text-fg-primary">
                  {travelKm} km
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>
    </header>
  );
};

export default WorkerDetailsHeader;
