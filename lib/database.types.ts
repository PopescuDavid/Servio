export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_events: {
        Row: {
          actor_user_id: string | null
          client_ip: unknown
          client_user_agent: string | null
          created_at: string
          event_type: string
          id: string
          payload: Json
          restaurant_id: string | null
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          actor_user_id?: string | null
          client_ip?: unknown
          client_user_agent?: string | null
          created_at?: string
          event_type: string
          id?: string
          payload?: Json
          restaurant_id?: string | null
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          actor_user_id?: string | null
          client_ip?: unknown
          client_user_agent?: string | null
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json
          restaurant_id?: string | null
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          hero_img_colors: string[]
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          name_en: string | null
          position: number
          restaurant_id: string
          tagline: string
          tagline_en: string | null
          theme: Database["public"]["Enums"]["tile_theme"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          hero_img_colors?: string[]
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          name_en?: string | null
          position?: number
          restaurant_id: string
          tagline?: string
          tagline_en?: string | null
          theme?: Database["public"]["Enums"]["tile_theme"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          hero_img_colors?: string[]
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          name_en?: string | null
          position?: number
          restaurant_id?: string
          tagline?: string
          tagline_en?: string | null
          theme?: Database["public"]["Enums"]["tile_theme"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      item_option_choices: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          item_option_id: string
          label: string
          label_en: string | null
          position: number
          price_delta_bani: number
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          item_option_id: string
          label: string
          label_en?: string | null
          position?: number
          price_delta_bani?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          item_option_id?: string
          label?: string
          label_en?: string | null
          position?: number
          price_delta_bani?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_option_choices_item_option_id_fkey"
            columns: ["item_option_id"]
            isOneToOne: false
            referencedRelation: "item_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_option_choices_item_option_id_fkey"
            columns: ["item_option_id"]
            isOneToOne: false
            referencedRelation: "public_item_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_option_choices_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_option_choices_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      item_options: {
        Row: {
          created_at: string
          id: string
          is_required: boolean
          item_id: string
          kind: Database["public"]["Enums"]["option_kind"]
          name: string
          name_en: string | null
          position: number
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_required?: boolean
          item_id: string
          kind?: Database["public"]["Enums"]["option_kind"]
          name: string
          name_en?: string | null
          position?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_required?: boolean
          item_id?: string
          kind?: Database["public"]["Enums"]["option_kind"]
          name?: string
          name_en?: string | null
          position?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_options_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_options_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "public_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_options_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_options_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          allergens: string[]
          category_id: string
          cost_bani: number | null
          created_at: string
          description: string
          description_en: string | null
          id: string
          image_url: string | null
          img_colors: string[]
          is_available: boolean
          name: string
          name_en: string | null
          position: number
          price_bani: number
          restaurant_id: string
          station: Database["public"]["Enums"]["station"]
          tag: string | null
          tag_en: string | null
          updated_at: string
          volume_ml: number | null
          weight_grams: number | null
        }
        Insert: {
          allergens?: string[]
          category_id: string
          cost_bani?: number | null
          created_at?: string
          description?: string
          description_en?: string | null
          id?: string
          image_url?: string | null
          img_colors?: string[]
          is_available?: boolean
          name: string
          name_en?: string | null
          position?: number
          price_bani: number
          restaurant_id: string
          station?: Database["public"]["Enums"]["station"]
          tag?: string | null
          tag_en?: string | null
          updated_at?: string
          volume_ml?: number | null
          weight_grams?: number | null
        }
        Update: {
          allergens?: string[]
          category_id?: string
          cost_bani?: number | null
          created_at?: string
          description?: string
          description_en?: string | null
          id?: string
          image_url?: string | null
          img_colors?: string[]
          is_available?: boolean
          name?: string
          name_en?: string | null
          position?: number
          price_bani?: number
          restaurant_id?: string
          station?: Database["public"]["Enums"]["station"]
          tag?: string | null
          tag_en?: string | null
          updated_at?: string
          volume_ml?: number | null
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          id: string
          payload: Json
          resolved_at: string | null
          resolved_by: string | null
          restaurant_id: string
          status: Database["public"]["Enums"]["notification_status"]
          table_id: string
          table_session_id: string | null
          type: Database["public"]["Enums"]["notification_type"]
          updated_at: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          id?: string
          payload?: Json
          resolved_at?: string | null
          resolved_by?: string | null
          restaurant_id: string
          status?: Database["public"]["Enums"]["notification_status"]
          table_id: string
          table_session_id?: string | null
          type: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          id?: string
          payload?: Json
          resolved_at?: string | null
          resolved_by?: string | null
          restaurant_id?: string
          status?: Database["public"]["Enums"]["notification_status"]
          table_id?: string
          table_session_id?: string | null
          type?: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_table_session_id_fkey"
            columns: ["table_session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          item_id: string | null
          line_total_bani: number
          name_snapshot: string
          options_snapshot: Json
          order_id: string
          prepared_at: string | null
          quantity: number
          restaurant_id: string
          served_at: string | null
          station: Database["public"]["Enums"]["station"]
          status: Database["public"]["Enums"]["order_item_status"]
          unit_price_bani_snapshot: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id?: string | null
          line_total_bani: number
          name_snapshot: string
          options_snapshot?: Json
          order_id: string
          prepared_at?: string | null
          quantity?: number
          restaurant_id: string
          served_at?: string | null
          station: Database["public"]["Enums"]["station"]
          status?: Database["public"]["Enums"]["order_item_status"]
          unit_price_bani_snapshot: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string | null
          line_total_bani?: number
          name_snapshot?: string
          options_snapshot?: Json
          order_id?: string
          prepared_at?: string | null
          quantity?: number
          restaurant_id?: string
          served_at?: string | null
          station?: Database["public"]["Enums"]["station"]
          status?: Database["public"]["Enums"]["order_item_status"]
          unit_price_bani_snapshot?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "public_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          cancelled_at: string | null
          created_at: string
          currency: string
          fiscal_receipt_id: string | null
          id: string
          notes: string
          paid_at: string | null
          placed_by: string | null
          restaurant_id: string
          served_at: string | null
          service_charge_bani: number
          status: Database["public"]["Enums"]["order_status"]
          stripe_payment_intent_id: string | null
          stripe_refund_id: string | null
          subtotal_bani: number
          table_session_id: string | null
          tax_bani: number
          total_bani: number
          updated_at: string
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          currency: string
          fiscal_receipt_id?: string | null
          id?: string
          notes?: string
          paid_at?: string | null
          placed_by?: string | null
          restaurant_id: string
          served_at?: string | null
          service_charge_bani?: number
          status?: Database["public"]["Enums"]["order_status"]
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          subtotal_bani?: number
          table_session_id?: string | null
          tax_bani?: number
          total_bani?: number
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          currency?: string
          fiscal_receipt_id?: string | null
          id?: string
          notes?: string
          paid_at?: string | null
          placed_by?: string | null
          restaurant_id?: string
          served_at?: string | null
          service_charge_bani?: number
          status?: Database["public"]["Enums"]["order_status"]
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          subtotal_bani?: number
          table_session_id?: string | null
          tax_bani?: number
          total_bani?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_table_session_id_fkey"
            columns: ["table_session_id"]
            isOneToOne: false
            referencedRelation: "table_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string
          locale: string | null
          p256dh: string
          restaurant_id: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string
          locale?: string | null
          p256dh: string
          restaurant_id: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string
          locale?: string | null
          p256dh?: string
          restaurant_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_members: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          restaurant_id: string
          role: Database["public"]["Enums"]["member_role"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          restaurant_id: string
          role: Database["public"]["Enums"]["member_role"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          restaurant_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          accepts_card: boolean
          accepts_cash: boolean
          address: string | null
          brand_mark: string
          business_hours: Json
          city: string | null
          country_code: string
          created_at: string
          currency: string
          has_bar_staff: boolean
          id: string
          is_accepting_orders: boolean
          is_published: boolean
          locale: string
          logo_url: string | null
          menu_version: number
          min_order_bani: number
          name: string
          service_charge_bps: number
          session_default_minutes: number
          session_mode: Database["public"]["Enums"]["session_mode"]
          slug: string
          support_email: string | null
          support_phone: string | null
          tax_id: string | null
          tax_rate_bps: number
          theme_overrides: Json
          timezone: string
          updated_at: string
        }
        Insert: {
          accepts_card?: boolean
          accepts_cash?: boolean
          address?: string | null
          brand_mark?: string
          business_hours?: Json
          city?: string | null
          country_code?: string
          created_at?: string
          currency?: string
          has_bar_staff?: boolean
          id?: string
          is_accepting_orders?: boolean
          is_published?: boolean
          locale?: string
          logo_url?: string | null
          menu_version?: number
          min_order_bani?: number
          name: string
          service_charge_bps?: number
          session_default_minutes?: number
          session_mode?: Database["public"]["Enums"]["session_mode"]
          slug: string
          support_email?: string | null
          support_phone?: string | null
          tax_id?: string | null
          tax_rate_bps?: number
          theme_overrides?: Json
          timezone?: string
          updated_at?: string
        }
        Update: {
          accepts_card?: boolean
          accepts_cash?: boolean
          address?: string | null
          brand_mark?: string
          business_hours?: Json
          city?: string | null
          country_code?: string
          created_at?: string
          currency?: string
          has_bar_staff?: boolean
          id?: string
          is_accepting_orders?: boolean
          is_published?: boolean
          locale?: string
          logo_url?: string | null
          menu_version?: number
          min_order_bani?: number
          name?: string
          service_charge_bps?: number
          session_default_minutes?: number
          session_mode?: Database["public"]["Enums"]["session_mode"]
          slug?: string
          support_email?: string | null
          support_phone?: string | null
          tax_id?: string | null
          tax_rate_bps?: number
          theme_overrides?: Json
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      table_sessions: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          client_ip: unknown
          client_user_agent: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          expires_at: string
          id: string
          last_activity_at: string
          mode: Database["public"]["Enums"]["session_mode"]
          opened_at: string
          opened_by: string | null
          restaurant_id: string
          status: Database["public"]["Enums"]["session_status"]
          table_id: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          client_ip?: unknown
          client_user_agent?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          expires_at: string
          id?: string
          last_activity_at?: string
          mode: Database["public"]["Enums"]["session_mode"]
          opened_at?: string
          opened_by?: string | null
          restaurant_id: string
          status?: Database["public"]["Enums"]["session_status"]
          table_id: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          client_ip?: unknown
          client_user_agent?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          last_activity_at?: string
          mode?: Database["public"]["Enums"]["session_mode"]
          opened_at?: string
          opened_by?: string | null
          restaurant_id?: string
          status?: Database["public"]["Enums"]["session_status"]
          table_id?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "table_sessions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_sessions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_sessions_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "tables"
            referencedColumns: ["id"]
          },
        ]
      }
      tables: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          label: string | null
          qr_revision: number
          restaurant_id: string
          seats: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          qr_revision?: number
          restaurant_id: string
          seats?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          qr_revision?: number
          restaurant_id?: string
          seats?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_categories: {
        Row: {
          hero_img_colors: string[] | null
          id: string | null
          image_url: string | null
          name: string | null
          name_en: string | null
          position: number | null
          restaurant_id: string | null
          tagline: string | null
          tagline_en: string | null
          theme: Database["public"]["Enums"]["tile_theme"] | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      public_item_option_choices: {
        Row: {
          id: string | null
          is_default: boolean | null
          item_option_id: string | null
          label: string | null
          label_en: string | null
          position: number | null
          price_delta_bani: number | null
        }
        Relationships: [
          {
            foreignKeyName: "item_option_choices_item_option_id_fkey"
            columns: ["item_option_id"]
            isOneToOne: false
            referencedRelation: "item_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_option_choices_item_option_id_fkey"
            columns: ["item_option_id"]
            isOneToOne: false
            referencedRelation: "public_item_options"
            referencedColumns: ["id"]
          },
        ]
      }
      public_item_options: {
        Row: {
          id: string | null
          is_required: boolean | null
          item_id: string | null
          kind: Database["public"]["Enums"]["option_kind"] | null
          name: string | null
          name_en: string | null
          position: number | null
        }
        Relationships: [
          {
            foreignKeyName: "item_options_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_options_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "public_items"
            referencedColumns: ["id"]
          },
        ]
      }
      public_items: {
        Row: {
          allergens: string[] | null
          category_id: string | null
          description: string | null
          description_en: string | null
          id: string | null
          image_url: string | null
          img_colors: string[] | null
          name: string | null
          name_en: string | null
          position: number | null
          price_bani: number | null
          restaurant_id: string | null
          tag: string | null
          tag_en: string | null
          volume_ml: number | null
          weight_grams: number | null
        }
        Relationships: [
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "public_restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      public_restaurants: {
        Row: {
          accepts_card: boolean | null
          accepts_cash: boolean | null
          address: string | null
          brand_mark: string | null
          business_hours: Json | null
          city: string | null
          currency: string | null
          id: string | null
          is_accepting_orders: boolean | null
          locale: string | null
          logo_url: string | null
          menu_version: number | null
          min_order_bani: number | null
          name: string | null
          service_charge_bps: number | null
          session_mode: Database["public"]["Enums"]["session_mode"] | null
          slug: string | null
          support_email: string | null
          support_phone: string | null
          tax_rate_bps: number | null
          theme_overrides: Json | null
          timezone: string | null
        }
        Insert: {
          accepts_card?: boolean | null
          accepts_cash?: boolean | null
          address?: string | null
          brand_mark?: string | null
          business_hours?: Json | null
          city?: string | null
          currency?: string | null
          id?: string | null
          is_accepting_orders?: boolean | null
          locale?: string | null
          logo_url?: string | null
          menu_version?: number | null
          min_order_bani?: number | null
          name?: string | null
          service_charge_bps?: number | null
          session_mode?: Database["public"]["Enums"]["session_mode"] | null
          slug?: string | null
          support_email?: string | null
          support_phone?: string | null
          tax_rate_bps?: number | null
          theme_overrides?: Json | null
          timezone?: string | null
        }
        Update: {
          accepts_card?: boolean | null
          accepts_cash?: boolean | null
          address?: string | null
          brand_mark?: string | null
          business_hours?: Json | null
          city?: string | null
          currency?: string | null
          id?: string | null
          is_accepting_orders?: boolean | null
          locale?: string | null
          logo_url?: string | null
          menu_version?: number | null
          min_order_bani?: number | null
          name?: string | null
          service_charge_bps?: number | null
          session_mode?: Database["public"]["Enums"]["session_mode"] | null
          slug?: string | null
          support_email?: string | null
          support_phone?: string | null
          tax_rate_bps?: number | null
          theme_overrides?: Json | null
          timezone?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      abandon_table: {
        Args: { p_actor_user_id: string; p_session_id: string }
        Returns: undefined
      }
      claim_notification_atomic: {
        Args: {
          p_notification_id: string
          p_restaurant_id: string
          p_user_id: string
        }
        Returns: string
      }
      find_or_create_table_session: {
        Args: {
          p_minutes: number
          p_mode: Database["public"]["Enums"]["session_mode"]
          p_restaurant_id: string
          p_table_id: string
        }
        Returns: string
      }
      merge_notification_ready: {
        Args: {
          p_item_count: number
          p_order_fully_ready: boolean
          p_order_id: string
          p_ready_at: string
          p_restaurant_id: string
          p_station: string
          p_total_bani: number
        }
        Returns: string
      }
      merge_notification_served: {
        Args: {
          p_order_id: string
          p_restaurant_id: string
          p_served_at: string
          p_station: string
          p_user_id: string
        }
        Returns: {
          fully_served: boolean
          notification_id: string
          was_resolved: boolean
        }[]
      }
      settle_table: {
        Args: { p_actor_user_id: string; p_session_id: string }
        Returns: undefined
      }
      touch_session: {
        Args: { p_minutes: number; p_session_id: string }
        Returns: undefined
      }
    }
    Enums: {
      member_role: "owner" | "manager" | "waiter" | "kitchen" | "bar"
      notification_status: "pending" | "claimed" | "resolved"
      notification_type:
        | "check_requested"
        | "help_requested"
        | "order_placed"
        | "order_ready"
      option_kind: "single" | "multi"
      order_item_status:
        | "pending"
        | "preparing"
        | "ready"
        | "served"
        | "cancelled"
      order_status:
        | "pending_payment"
        | "paid"
        | "preparing"
        | "ready"
        | "served"
        | "cancelled"
        | "refunded"
      session_mode: "auto_open_on_scan" | "staff_open_required"
      session_status: "active" | "closed" | "expired" | "abandoned"
      station: "kitchen" | "bar"
      tile_theme: "light" | "parchment" | "dark"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      member_role: ["owner", "manager", "waiter", "kitchen", "bar"],
      notification_status: ["pending", "claimed", "resolved"],
      notification_type: [
        "check_requested",
        "help_requested",
        "order_placed",
        "order_ready",
      ],
      option_kind: ["single", "multi"],
      order_item_status: [
        "pending",
        "preparing",
        "ready",
        "served",
        "cancelled",
      ],
      order_status: [
        "pending_payment",
        "paid",
        "preparing",
        "ready",
        "served",
        "cancelled",
        "refunded",
      ],
      session_mode: ["auto_open_on_scan", "staff_open_required"],
      session_status: ["active", "closed", "expired", "abandoned"],
      station: ["kitchen", "bar"],
      tile_theme: ["light", "parchment", "dark"],
    },
  },
} as const
