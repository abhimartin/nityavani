# Owner-run targets. CI never applies Terraform; the deploy workflow only syncs the
# built site. AWS_PROFILE is set here, never as `profile` in providers.tf.
PROFILE ?= vcard-aws-cli
TF      := terraform -chdir=infra

.PHONY: help login init plan apply outputs fmt validate tfsec tfsec-baseline test build preview

help:
	@grep -E '^[a-z-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

login: ## 12h MFA session
	aws-login vcard

# backend.hcl is gitignored (the state bucket name carries the account id). It must
# exist, or init would silently configure no backend and plan would build local state.
init: ## terraform init with the private backend config
	@test -f infra/backend.hcl || (echo "infra/backend.hcl missing: copy infra/backend.hcl.example and fill in the bucket"; exit 2)
	AWS_PROFILE=$(PROFILE) $(TF) init -input=false -backend-config=backend.hcl

plan: init ## terraform plan (read-only)
	AWS_PROFILE=$(PROFILE) $(TF) plan -input=false

# The guarded apply, as on the quiz: clean tree, on main, plan to a file, show the
# summary, ask, apply exactly that file. A dirty tree or a feature branch applies
# infrastructure nobody reviewed.
apply: init ## Guarded apply: clean main only, plan file, confirm
	@test -z "$$(git status --porcelain)" || (echo "refusing: working tree is dirty"; exit 2)
	@test "$$(git rev-parse --abbrev-ref HEAD)" = "main" || (echo "refusing: not on main"; exit 2)
	@echo "applying $$(git log -1 --oneline)"
	@AWS_PROFILE=$(PROFILE) $(TF) plan -input=false -no-color -out=tfplan.guarded | grep -E '^Plan:|No changes|will be (created|updated|destroyed|replaced)'
	@printf "apply this plan? [y/N] " && read a && [ "$$a" = "y" ] || (echo "not applied"; rm -f infra/tfplan.guarded; exit 1)
	@AWS_PROFILE=$(PROFILE) $(TF) apply -input=false tfplan.guarded; s=$$?; rm -f infra/tfplan.guarded; exit $$s

outputs: ## Terraform outputs (DNS records, ids)
	AWS_PROFILE=$(PROFILE) $(TF) output

fmt: ## Format Terraform
	$(TF) fmt -recursive

validate: ## Validate without a backend
	$(TF) init -backend=false -input=false >/dev/null && $(TF) validate

tfsec: ## tfsec + suppression baseline
	tfsec infra/ --no-colour
	node scripts/check-tfsec-ignores.ts

tfsec-baseline: ## Regenerate infra/tfsec-ignores.json after a reviewed suppression change
	tfsec infra/ --format json --include-ignored 2>/dev/null | python3 -c "import json,sys,collections; r=(json.load(sys.stdin).get('results') or []); print(json.dumps(dict(sorted(collections.Counter(x['long_id'] for x in r if x.get('status')==2).items())), indent=2))" > infra/tfsec-ignores.json
	@echo "regenerated infra/tfsec-ignores.json: review the diff, do not commit it blind"

test: ## Unit tests
	npm test

build: ## Build the site into dist/
	npm run build

preview: build ## Serve the production build locally
	npm run preview
