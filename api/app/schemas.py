"""Pydantic v2 request bodies. Every field the client sends is validated here
before it reaches a service. Weights are always integer grams."""
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from .vocab import (
    MIN_LISTING_G, AcceptableCondition, Colour, Condition, Fabric, Format, LotColour, LotFabric, LotFormat, MakerType,
    OrgCategory, ProductType, RejectionReason, SellerCategory,
)

Grams = Annotated[int, Field(ge=1, le=500_000)]
Username = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[a-z0-9_.-]{3,40}$")]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Lat = Annotated[float, Field(ge=-90, le=90)]
Lng = Annotated[float, Field(ge=-180, le=180)]


class LoginBody(BaseModel):
    username: Username
    password: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class _BaseRegistration(BaseModel):
    username: Username
    password: Annotated[str, StringConstraints(min_length=8, max_length=200)]
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] | None = None
    email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    consent: bool = Field(default=False, validate_default=True)  # validated even when omitted

    @field_validator("consent")
    @classmethod
    def _consent_given(cls, v: bool) -> bool:
        if not v:
            raise ValueError("You must agree to the privacy notice to create an account")
        return v


class SellerRegistration(_BaseRegistration):
    account_type: Literal["seller"]
    name: ShortText
    phone: Annotated[str, StringConstraints(strip_whitespace=True, min_length=6, max_length=30)]
    category: SellerCategory
    locality: ShortText
    address_line: ShortText
    lat: Lat
    lng: Lng
    availability: LongText | None = None


class MakerRegistration(_BaseRegistration):
    account_type: Literal["maker"]
    name: ShortText
    maker_type: MakerType
    organisation_name: ShortText | None = None
    locality: ShortText
    product_interests: list[ShortText] = Field(default_factory=list, max_length=20)
    preferred_fabrics: list[Fabric] = Field(default_factory=list)


class NgoRegistration(_BaseRegistration):
    account_type: Literal["ngo"]
    organisation_name: ShortText
    contact_person: ShortText
    category: OrgCategory
    operating_area: ShortText
    collection_capacity_kg: Annotated[int, Field(ge=0, le=100_000)] = 0
    collectors_count: Annotated[int, Field(ge=0, le=10_000)] = 0
    hub_details: LongText | None = None


class LotCreate(BaseModel):
    fabric_family: LotFabric
    colour: LotColour
    format: LotFormat
    condition: Condition
    estimated_g: Annotated[int, Field(ge=MIN_LISTING_G, le=500_000)]
    fabric_other: ShortText | None = None   # required when the matching field is "other"
    colour_other: ShortText | None = None
    format_other: ShortText | None = None
    piece_count: Annotated[int, Field(ge=1, le=100_000)] | None = None
    min_dimension_cm: Annotated[int, Field(ge=1, le=1000)] | None = None
    pickup_address: ShortText | None = None   # defaults to seller profile address
    locality: ShortText | None = None
    pickup_lat: Lat | None = None
    pickup_lng: Lng | None = None
    pickup_availability: LongText | None = None
    available_until: date | None = None
    notes: LongText | None = None

    @model_validator(mode="after")
    def _coords_together(self):
        if (self.pickup_lat is None) != (self.pickup_lng is None):
            raise ValueError("pickup_lat and pickup_lng must be provided together")
        for field, name in (("fabric_family", "fabric"), ("colour", "colour"), ("format", "format")):
            other = f"{name}_other"
            if getattr(self, field) == "other":
                if not getattr(self, other):
                    raise ValueError(f"Describe the {name} when you choose Other")
            else:
                setattr(self, other, None)
        return self


class RequestCreate(BaseModel):
    title: ShortText
    intended_use: ShortText
    preferred_fabric: Fabric
    substitute_fabrics: list[Fabric] = Field(default_factory=list)
    preferred_colours: list[Colour] = Field(default_factory=list)
    rejected_colours: list[Colour] = Field(default_factory=list)
    preferred_formats: list[Format] = Field(default_factory=list)
    acceptable_conditions: list[AcceptableCondition] = Field(default_factory=lambda: ["clean_dry"], min_length=1)
    required_g: Annotated[int, Field(ge=100, le=1_000_000)]
    tolerance_pct: Annotated[int, Field(ge=0, le=50)] = 10
    min_dimension_cm: Annotated[int, Field(ge=1, le=1000)] | None = None
    deadline: date | None = None
    budget_note: LongText | None = None

    @model_validator(mode="after")
    def _consistent(self):
        self.substitute_fabrics = sorted(set(self.substitute_fabrics) - {self.preferred_fabric})
        if set(self.preferred_colours) & set(self.rejected_colours):
            raise ValueError("A colour cannot be both preferred and rejected")
        if self.deadline and self.deadline < date.today():
            raise ValueError("Deadline cannot be in the past")
        return self


class CollectBody(BaseModel):
    actual_g: Grams
    observed_condition: Condition
    discrepancy_reason: LongText | None = None


class SkipBody(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]


class ReceiveBody(BaseModel):
    received_g: Annotated[int, Field(ge=0, le=500_000)]
    received_condition: Condition
    discrepancy_reason: LongText | None = None
    inspection_notes: LongText | None = None


class ProcessingInputBody(BaseModel):
    input_id: str
    usable_g: Annotated[int, Field(ge=0, le=500_000)]
    rejected_g: Annotated[int, Field(ge=0, le=500_000)]
    loss_g: Annotated[int, Field(ge=0, le=500_000)]
    rejection_reasons: list[RejectionReason] = Field(default_factory=list)
    verified_fabric: Fabric | None = None


class ProcessingCompleteBody(BaseModel):
    inputs: list[ProcessingInputBody] = Field(min_length=1)
    notes: LongText | None = None


class ProcessingCorrectionBody(ProcessingInputBody):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]


class ProductCreate(BaseModel):
    processing_code: ShortText
    title: ShortText
    product_type: ProductType
    description: LongText = ""
    care_instructions: LongText = ""
    quantity: Annotated[int, Field(ge=1, le=10_000)] = 1
    material_used_g: Grams
    publish: bool = True
    price_inr: Annotated[int, Field(ge=1, le=100_000)] | None = None  # None = not for sale yet
    artisan_note: LongText = ""


class ProductListingBody(BaseModel):
    price_inr: Annotated[int, Field(ge=1, le=100_000)] | None = None
    artisan_note: LongText | None = None


class OrderLine(BaseModel):
    code: ShortText
    quantity: Annotated[int, Field(ge=1, le=20)]


class OrderCreate(BaseModel):
    items: list[OrderLine] = Field(min_length=1, max_length=20)
    buyer_name: ShortText
    buyer_phone: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9+\- ]{10,15}$")]
    buyer_email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    address_line: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=300)]
    city: ShortText
    pincode: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[1-9][0-9]{5}$")]
    payment_method: Literal["upi", "cod"]
    consent: bool = Field(default=False, validate_default=True)

    @field_validator("consent")
    @classmethod
    def _consent_given(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Please agree to share your address with the makers who will ship your order")
        return v


class RazorpayVerifyBody(BaseModel):
    razorpay_order_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    razorpay_payment_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    razorpay_signature: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]


class ReviewBody(BaseModel):
    decision: Literal["approve", "reject", "suspend"]
    note: LongText | None = None


class RoleChangeBody(BaseModel):
    role: Literal["seller", "maker", "ngo", "collector", "processor"]
    action: Literal["grant", "revoke"]
    # Collector settings (used when granting 'collector')
    capacity_g: Annotated[int, Field(ge=1000, le=500_000)] | None = None
    max_stops: Annotated[int, Field(ge=1, le=30)] | None = None
    start_lat: Lat | None = None
    start_lng: Lng | None = None


class CollectorUpdate(BaseModel):
    is_available: bool | None = None
    capacity_g: Annotated[int, Field(ge=1000, le=500_000)] | None = None
    max_stops: Annotated[int, Field(ge=1, le=30)] | None = None


class PickupBody(BaseModel):
    lot_codes: list[ShortText] = Field(min_length=1, max_length=30)
    collector_user_id: str | None = None  # None = nearest collector with spare capacity


class AssignBody(BaseModel):
    collector_user_id: str | None = None  # None = run automatic assignment again


class ProductStatusBody(BaseModel):
    status: Literal["published", "archived"]


class ResetBody(BaseModel):
    confirm: str

    @field_validator("confirm")
    @classmethod
    def _must_be_reset(cls, v: str) -> str:
        if v != "RESET":
            raise ValueError("Type RESET to confirm")
        return v
