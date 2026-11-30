import { MedusaContainer } from "@medusajs/framework"
import { asValue, createContainer } from "@medusajs/framework/awilix"
import { Modules } from "@medusajs/framework/utils"
import { createWorkflow, WorkflowResponse } from "@medusajs/workflows-sdk"
import { getActionsToComputeFromPromotionsStep } from "../get-actions-to-compute-from-promotions"

const run = async (
  name: string,
  computeActionContext: Record<string, unknown>,
  additionalPromotionContext?: Record<string, unknown>
) => {
  const computeActions = jest.fn().mockResolvedValue([])

  const container = createContainer() as unknown as MedusaContainer
  container.register(Modules.PROMOTION, asValue({ computeActions }))

  const workflow = createWorkflow(name, () => {
    return new WorkflowResponse(
      getActionsToComputeFromPromotionsStep({
        computeActionContext: computeActionContext as any,
        promotionCodesToApply: ["PROMO"],
        additional_promotion_context: additionalPromotionContext,
      })
    )
  })

  await workflow(container).run({ input: {} })

  return computeActions.mock.calls[0][1]
}

const currentItem = {
  id: "item_1",
  quantity: 1,
  subtotal: 1000,
  adjustments: [{ id: "adj_current", code: "PROMO", item_id: "item_1" }],
}

const currentShippingMethod = {
  id: "sm_1",
  subtotal: 500,
  adjustments: [
    { id: "smadj_current", code: "PROMO", shipping_method_id: "sm_1" },
  ],
}

describe("getActionsToComputeFromPromotionsStep", () => {
  it("should keep the current adjustments of the lines returned in the additional context", async () => {
    const context = await run(
      "get-actions-current-adjustments",
      {
        currency_code: "usd",
        items: [currentItem],
        shipping_methods: [currentShippingMethod],
      },
      {
        items: [
          {
            ...currentItem,
            custom_flag: "true",
            adjustments: [{ id: "adj_stale", code: "PROMO" }],
          },
        ],
        shipping_methods: [
          { ...currentShippingMethod, carrier: "acme", adjustments: [] },
        ],
      }
    )

    expect(context.items).toEqual([
      {
        ...currentItem,
        custom_flag: "true",
        adjustments: currentItem.adjustments,
      },
    ])
    expect(context.shipping_methods).toEqual([
      {
        ...currentShippingMethod,
        carrier: "acme",
        adjustments: currentShippingMethod.adjustments,
      },
    ])
  })

  it("should keep the additional context as is for other attributes and unknown lines", async () => {
    const unknownItem = {
      id: "item_unknown",
      adjustments: [{ id: "adj_unknown", code: "PROMO" }],
    }

    const context = await run(
      "get-actions-other-attributes",
      { currency_code: "usd", email: "cart@example.com", items: [currentItem] },
      { email: "hook@example.com", items: [unknownItem] }
    )

    expect(context).toEqual({
      currency_code: "usd",
      email: "hook@example.com",
      items: [unknownItem],
    })
  })
})
