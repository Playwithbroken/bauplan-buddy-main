import React from "react";
import { useOrganizationSetupState } from "@/components/organization/useOrganizationSetupState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";

export default function OrganizationSetup() {
  const { name, slug, loading, updateName, updateSlug, submitOrganization } =
    useOrganizationSetupState();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitOrganization();
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Setup Your Organization</CardTitle>
          <CardDescription>
            Create a new organization to get started.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Organization Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => updateName(e.target.value)}
                required
                placeholder="Acme Construction"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="slug">URL Slug</Label>
              <div className="flex items-center">
                <span className="text-gray-500 mr-2">app.bauplan.com/</span>
                <Input
                  id="slug"
                  value={slug}
                  onChange={(e) => updateSlug(e.target.value)}
                  required
                  placeholder="acme-construction"
                />
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating..." : "Create Organization"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
