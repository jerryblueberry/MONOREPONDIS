import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Badge } from '../../../ui/badge/badge'
import { Button } from '../../../ui/button/button'

const OverviewSkillsCard = ({ skills = {} }) => {
  const navigate = useNavigate()
  const tags = Array.isArray(skills.topTags) ? skills.topTags.filter(Boolean) : []
  const tagCount = Number(skills.tagCount || tags.length || 0)

  return (
    <section aria-labelledby="overview-skills-heading" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="overview-skills-heading"
          className="min-w-0 text-body-md font-semibold text-fg-primary"
        >
          Skills
        </h2>
        <span className="shrink-0 text-body-sm tabular-nums text-fg-secondary">
          {tagCount} listed
        </span>
      </div>

      {tags.length === 0 ? (
        <div className="mt-4">
          <p className="text-body-sm text-fg-secondary">
            Add skills on your profile so jobs can match you better.
          </p>
          <Button
            type="button"
            variant="link"
            size="md"
            className="mt-2 h-auto cursor-pointer px-0 py-0 text-fg-brand"
            trailingIcon={<ArrowRight aria-hidden="true" />}
            onClick={() => navigate('/my-profile')}
          >
            Edit profile
          </Button>
        </div>
      ) : (
        <>
          <ul className="mt-4 flex flex-wrap gap-2">
            {tags.slice(0, 8).map((tag) => (
              <li key={tag}>
                <Badge size="lg" variant="gray" fill="subtle">
                  {tag}
                </Badge>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="link"
            size="md"
            className="mt-3 h-auto cursor-pointer px-0 py-0 text-fg-brand"
            trailingIcon={<ArrowRight aria-hidden="true" />}
            onClick={() => navigate('/my-profile')}
          >
            Manage skills
          </Button>
        </>
      )}
    </section>
  )
}

OverviewSkillsCard.propTypes = {
  skills: PropTypes.shape({
    tagCount: PropTypes.number,
    topTags: PropTypes.arrayOf(PropTypes.string),
  }),
}

export default OverviewSkillsCard
