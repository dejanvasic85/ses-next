import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PortableText } from '@portabletext/react';
import Link from 'next/link';
import { googleReviews } from 'ses-reviews';

import type { PortableTextComponents } from '@portabletext/react';

import {
  getBlogPosts,
  getLocationPagesByServiceSlugs,
  getServices,
  getSiteSettings,
} from '@/lib/content/contentService';
import { brandedTitle } from '@/lib/pageTitle';
import { faqJsonLd, safeJsonLd } from '@/lib/structuredData';
import { Container } from '@/components/Container';
import { CustomImage } from '@/components/CustomImage';
import { ImageCarousel } from '@/components/ImageCarousel';
import { PageSection } from '@/components/PageSection';
import { RelatedServices } from '@/components/RelatedServices/RelatedServices';
import { ServiceLocations } from '@/components/ServiceLocations/ServiceLocations';
import { SanityImage } from '@/components/SanityImage';
import { ServiceBreadcrumb } from '@/components/ServiceBreadcrumb/ServiceBreadcrumb';
import type { GoogleReview, LocationPageNearbySuburbRef, ServiceItem } from '@/types';

type ServicePageProps = {
  params: Promise<{ slug: string[] }>;
};

type BreadcrumbItem = {
  name: string;
  item?: string;
};

const portableTextComponents: PortableTextComponents = {
  types: {
    image: ({ value }) => <CustomImage value={value} />,
  },
};

export async function generateStaticParams() {
  const services = await getServices();
  return services
    .filter(({ slug }) => slug)
    .map(({ slug, parentService }) => ({
      slug: parentService ? [parentService.slug, slug] : [slug],
    }));
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { slug: slugParam } = await params;
  const [services, siteSettings] = await Promise.all([getServices(), getSiteSettings()]);

  let service: ServiceItem | undefined;

  if (slugParam.length === 2) {
    const [parentSlug, childSlug] = slugParam;
    service = services.find((s) => s.slug === childSlug && s.parentService?.slug === parentSlug);
  } else {
    const [parentSlug] = slugParam;
    service = services.find((s) => s.slug === parentSlug && !s.parentService);
  }

  if (!service) {
    return {};
  }

  const canonicalPath = service.parentService
    ? `/services/${service.parentService.slug}/${service.slug}`
    : `/services/${service.slug}`;

  const title = service.seoTitle || service.name;
  const description = service.seoDescription ?? undefined;

  return {
    title: brandedTitle(title, siteSettings.companyName),
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title,
      description,
    },
  };
}

export default async function ServicePage({ params }: ServicePageProps) {
  const { slug: slugParam } = await params;

  if (slugParam.length === 0) {
    notFound();
  }

  const [services, siteSettings, blogPosts] = await Promise.all([getServices(), getSiteSettings(), getBlogPosts()]);

  let service: ServiceItem | undefined;

  if (slugParam.length === 2) {
    const [parentSlug, childSlug] = slugParam;
    service = services.find((s) => s.slug === childSlug && s.parentService?.slug === parentSlug);
  } else {
    const [parentSlug] = slugParam;
    service = services.find((s) => s.slug === parentSlug && !s.parentService);
  }

  if (!service) {
    notFound();
  }

  const currentService = service;
  const childServices = services.filter((s) => s.parentService?.slug === currentService.slug);
  const filteredBlogPosts = blogPosts.filter(({ tags }) => tags.includes(currentService.slug));
  const serviceSlugs = currentService.parentService
    ? [currentService.slug, currentService.parentService.slug]
    : [currentService.slug];
  let locationPages: LocationPageNearbySuburbRef[] = [];

  try {
    locationPages = await getLocationPagesByServiceSlugs(serviceSlugs);
  } catch (error) {
    console.error('Failed to fetch location pages for service page:', error);
  }

  const { baseUrl, companyName, phone, companyLogo, streetAddress, suburb, state, postcode } = siteSettings;
  const servicesUrl = new URL('services/', baseUrl).toString();
  const servicePath = service.parentService
    ? `services/${service.parentService.slug}/${service.slug}`
    : `services/${service.slug}`;
  const pageUrl = new URL(servicePath, baseUrl).toString();

  const breadcrumbItems: BreadcrumbItem[] = service.parentService
    ? [
        { name: 'Home', item: baseUrl },
        { name: 'Services', item: servicesUrl },
        {
          name: service.parentService.name,
          item: new URL(`services/${service.parentService.slug}`, baseUrl).toString(),
        },
        { name: service.name },
      ]
    : [{ name: 'Home', item: baseUrl }, { name: 'Services', item: servicesUrl }, { name: service.name }];

  const ratingCount = Number(googleReviews.numberOfReviews.replace('reviews', '').trim());
  const ratingValue = Number(googleReviews.overallRatingValue.replace('.0', '').trim());
  const reviewsJson = googleReviews.reviews.slice(0, 9).map(({ comment, reviewer, starRating }: GoogleReview) => ({
    author: { '@type': 'Person', name: reviewer.displayName },
    reviewBody: comment,
    reviewRating: {
      bestRating: '5',
      worstRating: '1',
      ratingValue: String(starRating),
    },
  }));

  const localBusinessJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: companyName,
    description: service.description,
    address: {
      '@type': 'PostalAddress',
      streetAddress,
      addressLocality: suburb,
      addressRegion: state,
      postalCode: postcode,
      addressCountry: 'AU',
    },
    telephone: phone,
    image: companyLogo,
    url: pageUrl,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue,
      ratingCount,
      bestRating: 5,
      worstRating: 1,
    },
    review: reviewsJson,
  };

  const serviceJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: service.name,
    description: service.description,
    provider: {
      '@type': 'Electrician',
      name: companyName,
      url: baseUrl,
    },
    areaServed: { '@type': 'City', name: 'Melbourne' },
    serviceType: service.serviceType || service.name,
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.item ? { item: item.item } : {}),
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(localBusinessJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(serviceJsonLd) }} />
      {service.faqs && service.faqs.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd(service.faqs)) }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }} />
      <ServiceBreadcrumb items={breadcrumbItems} />
      <PageSection>
        <Container width="wide" as="article" className="prose lg:prose-lg">
          <h1 className="text-center">{service.name}</h1>
          {service.content && <PortableText value={service.content} components={portableTextComponents} />}
        </Container>
        {service.imageGallery && <ImageCarousel images={service.imageGallery} serviceName={service.name} />}

        {childServices.length > 0 && <RelatedServices services={childServices} />}

        {locationPages.length > 0 && <ServiceLocations serviceName={service.name} locations={locationPages} />}

        {service.faqs && service.faqs.length > 0 && (
          <Container width="wide" as="section" className="mt-12 mb-8" aria-labelledby="faq-heading">
            <h2 id="faq-heading" className="text-base-content mb-6 text-3xl font-bold">
              Frequently Asked Questions
            </h2>
            <dl className="divide-base-300 divide-y">
              {service.faqs.map(({ question, answer }) => (
                <div key={question} className="py-6">
                  <dt className="text-base-content text-lg font-semibold">{question}</dt>
                  <dd className="text-base-content/70 mt-2">{answer}</dd>
                </div>
              ))}
            </dl>
          </Container>
        )}

        {filteredBlogPosts.length > 0 && (
          <Container width="wide" className="mt-12 mb-8">
            <h2 className="text-base-content mb-2 text-3xl font-bold">Related Blog Posts</h2>
            <p className="text-base-content/70 mb-6">Explore our {service.name.toLowerCase()} articles and insights</p>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredBlogPosts.map(({ id, title, slug: postSlug, description, photo, publishedAt }) => (
                <Link
                  key={id}
                  href={`/blog/${postSlug}`}
                  className="group surface-glass block overflow-hidden rounded-lg transition-transform duration-300 hover:-translate-y-0.5"
                >
                  <div className="bg-base-200 relative aspect-video overflow-hidden">
                    <SanityImage
                      src={photo}
                      alt={title}
                      fill
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="text-base-content group-hover:text-primary mb-2 line-clamp-2 text-xl font-semibold transition-colors">
                      {title}
                    </h3>
                    <p className="text-base-content/70 mb-3 line-clamp-3 text-sm">{description}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-base-content/70 text-xs">
                        {new Date(publishedAt).toLocaleDateString('en-AU', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span className="text-primary text-sm font-medium group-hover:underline">Read more →</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </Container>
        )}
      </PageSection>
    </>
  );
}
